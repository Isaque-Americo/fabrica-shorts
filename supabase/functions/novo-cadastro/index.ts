// Autocadastro pela tela de login: grava o pré-cadastro pendente (função solicitar_cadastro, que valida
// tudo) e avisa o(s) administrador(es) principal(is) por e-mail. Segredos: GMAIL_USER e GMAIL_APP_PASSWORD.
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
  const p = body?.p
  if (!p || typeof p !== 'object' || JSON.stringify(p).length > 6000) return json({ error: 'Dados inválidos.' }, 400)
  const { data: username, error } = await anon.rpc('solicitar_cadastro', { p })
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
      const t = nodemailer.createTransport({ host: 'smtp.gmail.com', port: 465, secure: true, auth: { user: gmailUser, pass: gmailPass } })
      await t.sendMail({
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
  return json({ ok: true, username, avisado })
})
