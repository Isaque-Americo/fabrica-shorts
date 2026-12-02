// Autocadastro pela tela de login: grava o pré-cadastro pendente (função solicitar_cadastro, que valida
// tudo) e avisa o(s) administrador(es) principal(is) por e-mail. Segredos: GMAIL_USER e GMAIL_APP_PASSWORD.
// action 'codigo' {email}: manda código de 6 dígitos para confirmar o e-mail (tabela codigos_contato).
// Cadastro só é gravado com p.codigoEmail certo (vale 15 min, 5 tentativas, 1 envio/min e 5/hora por e-mail).
import { createClient } from 'npm:@supabase/supabase-js@2.45.4'
import nodemailer from 'npm:nodemailer@6.9.16'

const ORIGIN = 'https://isaque-americo.github.io'
const APP = ORIGIN + '/fabrica-shorts/'
const CORS = {
  'Access-Control-Allow-Origin': ORIGIN,
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Vary': 'Origin',
}
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, 'Content-Type': 'application/json' } })
const url = Deno.env.get('SUPABASE_URL') || ''
const anonKey = Deno.env.get('SUPABASE_ANON_KEY') || ''
const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '', { auth: { persistSession: false, autoRefreshToken: false } })
const anon = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } })
const gmailUser = Deno.env.get('GMAIL_USER') || ''
const gmailPass = (Deno.env.get('GMAIL_APP_PASSWORD') || '').replace(/\s+/g, '')
const emailOk = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)
async function sha256(s: string) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('') }
const transp = () => nodemailer.createTransport({ host: 'smtp.gmail.com', port: 465, secure: true, auth: { user: gmailUser, pass: gmailPass } })
const h = (s: unknown) => String(s ?? '').replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c] as string))

async function emailsAdmins() {
  const { data } = await admin.from('user_profiles').select('user_id,contact_email').eq('role', 'admin').eq('is_principal', true)
  const out = new Set<string>()
  for (const p of data || []) {
    if (p.contact_email) { out.add(String(p.contact_email).toLowerCase()); continue }
    const { data: u } = await admin.auth.admin.getUserById(p.user_id)
    const e = u?.user?.email || ''
    if (e && !e.endsWith('@fabrica.interno')) out.add(e.toLowerCase())
  }
  return [...out]
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ error: 'Método não permitido.' }, 405)
  const origin = req.headers.get('origin')
  if (origin && origin !== ORIGIN) return json({ error: 'Origem não autorizada.' }, 403)
  const body = await req.json().catch(() => ({}))
  if (body?.action === 'codigo') {
    const email = String(body.email || '').trim().toLowerCase()
    if (!emailOk(email) || email.length > 120) return json({ error: 'Informe um e-mail válido.' }, 400)
    if (!gmailUser || !gmailPass) return json({ error: 'O envio de e-mail não está configurado.' }, 503)
    const agora = Date.now()
    // limite geral contra uso do formulário para disparar e-mails a terceiros
    const { count: naHora } = await admin.from('codigos_contato').select('email', { count: 'exact', head: true }).gt('sent_at', new Date(agora - 3600000).toISOString())
    if ((naHora || 0) >= 30) return json({ error: 'Muitos pedidos de código agora. Tente de novo mais tarde.' }, 429)
    const { data: at } = await admin.from('codigos_contato').select('*').eq('email', email).maybeSingle()
    let envios = 1, inicio = new Date(agora).toISOString()
    if (at) {
      if (agora - new Date(at.sent_at).getTime() < 60000) return json({ error: 'Espere 1 minuto para pedir outro código.' }, 429)
      const mesmaHora = agora - new Date(at.hour_start).getTime() < 3600000
      if (mesmaHora && at.sends_hour >= 5) return json({ error: 'Muitos códigos para este e-mail. Tente mais tarde.' }, 429)
      if (mesmaHora) { envios = at.sends_hour + 1; inicio = at.hour_start }
    }
    const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0')
    await admin.from('codigos_contato').upsert({ email, code_hash: await sha256(email + ':' + code), expires_at: new Date(agora + 15 * 60000).toISOString(), attempts: 0, sent_at: new Date(agora).toISOString(), sends_hour: envios, hour_start: inicio })
    try {
      await transp().sendMail({ from: `"OUTLINE Confecção" <${gmailUser}>`, to: email, subject: `Código de confirmação: ${code}`,
        text: `Seu código para confirmar o e-mail no cadastro da OUTLINE é: ${code}\n\nVale 15 minutos. Se não foi você, ignore.`,
        html: `<div style="font-family:Arial,sans-serif;max-width:460px;margin:auto;padding:24px;color:#0e0e0f"><p style="font-weight:800;letter-spacing:.04em;font-size:18px;margin:0 0 16px">OUTLINE</p><p>Seu código para confirmar o e-mail no cadastro:</p><p style="font-size:32px;font-weight:700;letter-spacing:.3em;background:#f4f4f2;border-radius:8px;padding:14px;text-align:center">${code}</p><p style="color:#666;font-size:13px">Vale 15 minutos. Se não foi você, ignore este e-mail.</p></div>` })
    } catch (_e) {
      await admin.from('codigos_contato').delete().eq('email', email)
      return json({ error: 'Não consegui enviar para esse e-mail. Confira se está certo.' }, 502)
    }
    return json({ ok: true })
  }
  const p = body?.p
  if (!p || typeof p !== 'object' || JSON.stringify(p).length > 6000) return json({ error: 'Dados inválidos.' }, 400)
  // e-mail confirmado por código antes de gravar
  const em = String(p.email || '').trim().toLowerCase(), cod = String(p.codigoEmail || '').trim()
  const INV = { error: 'Código do e-mail inválido ou vencido. Peça um novo código.' }
  if (!/^\d{6}$/.test(cod)) return json({ error: 'Confirme o e-mail com o código enviado.' }, 400)
  const { data: cc } = await admin.from('codigos_contato').select('*').eq('email', em).maybeSingle()
  if (!cc || new Date(cc.expires_at).getTime() < Date.now() || cc.attempts >= 5) return json(INV, 400)
  if (cc.code_hash !== await sha256(em + ':' + cod)) { await admin.from('codigos_contato').update({ attempts: cc.attempts + 1 }).eq('email', em); return json(INV, 400) }
  const { codigoEmail: _c, ...pLimpo } = p
  const { data: username, error } = await anon.rpc('solicitar_cadastro', { p: pLimpo })
  if (!error) await admin.from('codigos_contato').delete().eq('email', em)
  if (error) return json({ error: error.message }, 400)

  // aviso por e-mail: falhar aqui não desfaz o cadastro (o painel também avisa)
  let avisado = false
  try {
    const para = await emailsAdmins()
    if (para.length && gmailUser && gmailPass) {
      const rep = p.tipo === 'representante'
      const nome = rep ? p.nome : p.store_name
      let repNome = ''
      if (!rep && p.rep_id) { const { data: r } = await admin.from('docs').select('data').eq('id', String(p.rep_id)).maybeSingle(); repNome = r?.data?.nome || '' }
      const linhas = (rep
        ? [['Nome', p.nome], ['CPF', p.cpf], ['Celular', p.fone], ['E-mail', p.email], ['Cidade', [p.cidade, p.uf].filter(Boolean).join(' / ')], ['Região', p.regiao]]
        : [['Loja', p.store_name], ['Razão social', p.razaoSocial], ['CNPJ', p.cnpj], ['E-mail', p.email], ['Telefone', p.telefone], ['Endereço', [p.logradouro, p.numero, p.bairro].filter(Boolean).join(', ')], ['Cidade', [p.municipio, p.uf].filter(Boolean).join(' / ')], ['Representante', repNome]]
      ).filter(([, v]) => v)
      await transp().sendMail({
        from: `"OUTLINE Confecção" <${gmailUser}>`,
        to: para.join(','),
        subject: `Novo cadastro de ${rep ? 'representante' : 'lojista'}: ${nome}`,
        text: `Novo cadastro pela tela de login, esperando liberação.\n\nTipo: ${rep ? 'Representante' : 'Lojista'}\nUsuário: ${username}\n` + linhas.map(([k, v]) => `${k}: ${v}`).join('\n') + `\n\nPara liberar: ${APP} > Cadastros.`,
        html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px;color:#0e0e0f">
<p style="font-weight:800;letter-spacing:.04em;font-size:18px;margin:0 0 16px">OUTLINE</p>
<p><b>Novo cadastro de ${rep ? 'representante' : 'lojista'}</b> pela tela de login, esperando liberação.</p>
<table style="border-collapse:collapse;font-size:14px;margin:12px 0"><tr><td style="color:#666;padding:4px 14px 4px 0">Usuário</td><td><b>${h(username)}</b></td></tr>
${linhas.map(([k, v]) => `<tr><td style="color:#666;padding:4px 14px 4px 0">${h(k)}</td><td>${h(v)}</td></tr>`).join('')}</table>
<p><a href="${APP}" style="display:inline-block;background:#f97316;color:#0e0e0f;padding:10px 16px;border-radius:8px;text-decoration:none;font-weight:700">Abrir Cadastros</a></p></div>`,
      })
      avisado = true
    }
  } catch (_e) { /* segue: o cadastro já foi gravado */ }

  // lojista novo: avisa também o representante escolhido (e-mail do cadastro do representante ou da aba Representantes)
  let repAvisado = false
  try {
    if (p.tipo === 'lojista' && p.rep_id && gmailUser && gmailPass) {
      const rid = String(p.rep_id)
      const { data: r } = await admin.from('docs').select('data').eq('col', 'reps').eq('id', rid).maybeSingle()
      const { data: cr } = await admin.from('docs').select('data').eq('col', 'cadastros').eq('data->>tipoCadastro', 'representante').eq('data->>rep_id', rid)
      const emails = [...new Set([r?.data?.email, ...(cr || []).map((c) => c.data?.email)].map((e) => String(e || '').trim().toLowerCase()).filter((e) => emailOk(e) && !e.endsWith('@fabrica.interno')))]
      if (emails.length) {
        const cid = [p.municipio, p.uf].filter(Boolean).join(' / ')
        await transp().sendMail({
          from: `"OUTLINE Confecção" <${gmailUser}>`,
          to: emails.join(','),
          subject: `Nova loja escolheu você como representante: ${p.store_name}`,
          text: `Olá, ${r?.data?.nome || ''}.\n\nA loja ${p.store_name}${cid ? ` (${cid})` : ''} se cadastrou no OUTLINE e escolheu você como representante.\nContato: ${[p.telefone, p.email].filter(Boolean).join(' · ')}\n\nO acesso dela será liberado pela fábrica.`,
          html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px;color:#0e0e0f"><p style="font-weight:800;letter-spacing:.04em;font-size:18px;margin:0 0 16px">OUTLINE</p>
<p>Olá, ${h(r?.data?.nome || '')}.</p><p>A loja <b>${h(p.store_name)}</b>${cid ? ` (${h(cid)})` : ''} se cadastrou no OUTLINE e <b>escolheu você como representante</b>.</p>
<p style="font-size:14px">Contato: ${h([p.telefone, p.email].filter(Boolean).join(' · '))}</p><p style="color:#666;font-size:13px">O acesso dela será liberado pela fábrica.</p></div>`,
        })
        repAvisado = true
      }
    }
  } catch (_e) { /* segue */ }
  return json({ ok: true, username, avisado, repAvisado })
})
