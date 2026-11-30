// Recuperação de senha por código no e-mail (admin, lojista e representante).
// action 'request': { login } -> envia código de 6 dígitos ao e-mail de contato da conta.
// action 'confirm': { login, code, newPassword } -> troca a senha.
// Respostas de 'request' são sempre iguais, exista a conta ou não (não revela quem tem conta).
// E-mail sai pelo Gmail (SMTP 465). Segredos: GMAIL_USER e GMAIL_APP_PASSWORD (senha de app do Google).
import { createClient } from 'npm:@supabase/supabase-js@2.45.4'
import nodemailer from 'npm:nodemailer@6.9.16'

const ORIGIN = 'https://isaque-americo.github.io'
const INTERNAL_DOMAIN = '@fabrica.interno'
const VALIDADE_MIN = 15
const MAX_TENTATIVAS = 5
const ESPERA_REENVIO_S = 60
const MAX_ENVIOS_HORA = 5
const CORS = {
  'Access-Control-Allow-Origin': ORIGIN,
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Vary': 'Origin',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

const supabaseUrl = Deno.env.get('SUPABASE_URL') || ''
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''
const gmailUser = Deno.env.get('GMAIL_USER') || ''
const gmailPass = (Deno.env.get('GMAIL_APP_PASSWORD') || '').replace(/\s+/g, '')
const admin = createClient(supabaseUrl, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
})

const str = (v: unknown) => typeof v === 'string' ? v.trim() : ''
const emailValido = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)
const usernameValido = (v: string) => /^[a-z0-9.]{1,64}$/.test(v)
const GENERICO = { ok: true, message: 'Se a conta existir e tiver e-mail cadastrado, enviamos um código.' }

async function sha256(s: string) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('')
}
function codigo6() {
  const r = crypto.getRandomValues(new Uint32Array(1))[0] % 1000000
  return String(r).padStart(6, '0')
}
function regrasSenha(s: string) {
  const f: string[] = []
  if (s.length < 10) f.push('no mínimo 10 caracteres')
  if (!/[a-z]/.test(s)) f.push('uma letra minúscula')
  if (!/[A-Z]/.test(s)) f.push('uma letra maiúscula')
  if (!/[0-9]/.test(s)) f.push('um número')
  return f
}
const banido = (u: any) => Boolean(u?.banned_until && new Date(u.banned_until).getTime() > Date.now())

async function achaUsuarioPorEmail(email: string) {
  for (let page = 1; page <= 10; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 })
    if (error) throw new Error('auth')
    const u = data.users.find((x: any) => String(x.email || '').toLowerCase() === email)
    if (u) return u
    if (data.users.length < 1000) return null
  }
  return null
}

// Devolve { user, destino } ou null. destino = e-mail que recebe o código.
async function resolve(login: string) {
  login = login.toLowerCase()
  if (login.includes('@')) {
    if (!emailValido(login) || login.endsWith(INTERNAL_DOMAIN)) return null
    const user = await achaUsuarioPorEmail(login)
    if (!user || banido(user)) return null
    const { data: p } = await admin.from('user_profiles').select('role').eq('user_id', user.id).maybeSingle()
    if (p?.role !== 'admin') return null
    return { user, destino: login, nome: 'administrador' }
  }
  if (!usernameValido(login)) return null
  const user = await achaUsuarioPorEmail(login + INTERNAL_DOMAIN)
  if (!user || banido(user)) return null
  const { data: p } = await admin.from('user_profiles').select('role').eq('user_id', user.id).maybeSingle()
  if (!p || !['lojista', 'representante'].includes(p.role)) return null
  const { data: rows } = await admin.from('docs').select('data').eq('col', 'cadastros').eq('data->>username', login)
  if (!rows || rows.length !== 1) return null
  const d = rows[0].data || {}
  if (str(d.acessoStatus) === 'recusado' || str(d.acessoStatus) === 'desativado') return null
  const destino = str(d.email).toLowerCase()
  if (!emailValido(destino)) return null
  return { user, destino, nome: str(d.store_name) || str(d.nome) || login }
}

async function enviaEmail(para: string, nome: string, code: string) {
  const t = nodemailer.createTransport({ host: 'smtp.gmail.com', port: 465, secure: true, auth: { user: gmailUser, pass: gmailPass } })
  await t.sendMail({
    from: `"OUTLINE Confecção" <${gmailUser}>`,
    to: para,
    subject: `Seu código de recuperação: ${code}`,
    text: `Olá, ${nome}.\n\nSeu código para criar uma nova senha no OUTLINE é: ${code}\n\nEle vale ${VALIDADE_MIN} minutos. Se você não pediu, ignore este e-mail; sua senha continua a mesma.`,
    html: `<div style="font-family:Arial,sans-serif;max-width:460px;margin:auto;padding:24px;color:#0e0e0f">
<p style="font-weight:800;letter-spacing:.04em;font-size:18px;margin:0 0 16px">OUTLINE</p>
<p>Olá, ${nome.replace(/[<>&"]/g, '')}.</p><p>Seu código para criar uma nova senha:</p>
<p style="font-size:32px;font-weight:700;letter-spacing:.3em;background:#f4f4f2;border-radius:8px;padding:14px;text-align:center;margin:16px 0">${code}</p>
<p style="color:#666;font-size:13px">Vale ${VALIDADE_MIN} minutos. Se você não pediu, ignore este e-mail; sua senha continua a mesma.</p></div>`,
  })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ error: 'Método não permitido.' }, 405)
  const origin = req.headers.get('origin')
  if (origin && origin !== ORIGIN) return json({ error: 'Origem não autorizada.' }, 403)
  if (!supabaseUrl || !serviceKey) return json({ error: 'A função não está configurada no servidor.' }, 500)
  if (!gmailUser || !gmailPass) return json({ error: 'O envio de e-mail ainda não foi configurado. Fale com o administrador.' }, 503)

  try {
    const body = await req.json().catch(() => ({}))
    const action = str(body.action)
    const login = str(body.login)
    if (!login || login.length > 200) return json({ error: 'Informe o usuário ou e-mail.' }, 400)

    if (action === 'request') {
      const alvo = await resolve(login)
      if (!alvo) { await new Promise((r) => setTimeout(r, 400 + Math.random() * 400)); return json(GENERICO) }
      const agora = Date.now()
      const { data: atual } = await admin.from('codigos_senha').select('*').eq('user_id', alvo.user.id).maybeSingle()
      let envios = 1, inicio = new Date(agora).toISOString()
      if (atual) {
        if (agora - new Date(atual.sent_at).getTime() < ESPERA_REENVIO_S * 1000) return json(GENERICO)
        const mesmaHora = agora - new Date(atual.hour_start).getTime() < 3600 * 1000
        if (mesmaHora && atual.sends_hour >= MAX_ENVIOS_HORA) return json(GENERICO)
        if (mesmaHora) { envios = atual.sends_hour + 1; inicio = atual.hour_start }
      }
      const code = codigo6()
      const { error } = await admin.from('codigos_senha').upsert({
        user_id: alvo.user.id,
        code_hash: await sha256(alvo.user.id + ':' + code),
        expires_at: new Date(agora + VALIDADE_MIN * 60000).toISOString(),
        attempts: 0,
        sent_at: new Date(agora).toISOString(),
        sends_hour: envios,
        hour_start: inicio,
      })
      if (error) return json({ error: 'Não foi possível gerar o código. Tente de novo.' }, 500)
      try {
        await enviaEmail(alvo.destino, alvo.nome, code)
      } catch (_e) {
        await admin.from('codigos_senha').delete().eq('user_id', alvo.user.id)
        return json({ error: 'Não foi possível enviar o e-mail agora. Tente de novo em alguns minutos.' }, 502)
      }
      return json(GENERICO)
    }

    if (action === 'confirm') {
      const code = str(body.code)
      const nova = typeof body.newPassword === 'string' ? body.newPassword : ''
      const INVALIDO = { error: 'Código inválido ou vencido. Peça um novo código.' }
      if (!/^\d{6}$/.test(code)) return json(INVALIDO, 400)
      const fr = regrasSenha(nova)
      if (fr.length) return json({ error: 'A senha precisa ter ' + fr.join(', ') + '.' }, 400)
      const alvo = await resolve(login)
      if (!alvo) return json(INVALIDO, 400)
      const { data: atual } = await admin.from('codigos_senha').select('*').eq('user_id', alvo.user.id).maybeSingle()
      if (!atual || new Date(atual.expires_at).getTime() < Date.now() || atual.attempts >= MAX_TENTATIVAS) return json(INVALIDO, 400)
      if (atual.code_hash !== await sha256(alvo.user.id + ':' + code)) {
        await admin.from('codigos_senha').update({ attempts: atual.attempts + 1 }).eq('user_id', alvo.user.id)
        return json(INVALIDO, 400)
      }
      const { error } = await admin.auth.admin.updateUserById(alvo.user.id, { password: nova })
      if (error) {
        const m = /weak|pwned|leaked|compromised/i.test(error.message) ? 'Essa senha é fraca ou já apareceu em vazamentos. Escolha outra.' : 'Não foi possível trocar a senha. Tente de novo.'
        return json({ error: m }, 400)
      }
      await admin.from('codigos_senha').delete().eq('user_id', alvo.user.id)
      await admin.from('user_profiles').update({ must_change_password: false }).eq('user_id', alvo.user.id)
      return json({ ok: true })
    }

    return json({ error: 'Ação não reconhecida.' }, 400)
  } catch (_e) {
    return json({ error: 'Erro interno. Tente de novo.' }, 500)
  }
})
