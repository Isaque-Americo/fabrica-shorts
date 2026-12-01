// Envia o pedido em PDF por e-mail para o lojista e o representante do pedido.
// Quem chama precisa estar logado e conseguir ler o pedido (a leitura usa o login dele, então o RLS vale).
// Destinatários vêm SÓ dos cadastros (nunca do pedido ou do navegador): não dá para usar para mandar e-mail a terceiros.
// Envio automático (manual=false) só uma vez por pedido; reenvio manual no máximo 1 a cada 2 minutos.
import { createClient } from 'npm:@supabase/supabase-js@2.45.4'
import nodemailer from 'npm:nodemailer@6.9.16'

const ORIGIN = 'https://isaque-americo.github.io'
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
const gmailUser = Deno.env.get('GMAIL_USER') || ''
const gmailPass = (Deno.env.get('GMAIL_APP_PASSWORD') || '').replace(/\s+/g, '')
const emailOk = (e: unknown) => typeof e === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim()) && !e.endsWith('@fabrica.interno')
const h = (s: unknown) => String(s ?? '').replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c] as string))

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ error: 'Método não permitido.' }, 405)
  const origin = req.headers.get('origin')
  if (origin && origin !== ORIGIN) return json({ error: 'Origem não autorizada.' }, 403)
  if (!gmailUser || !gmailPass) return json({ error: 'O envio de e-mail não está configurado.' }, 503)
  const auth = req.headers.get('authorization') || ''
  const comoUsuario = createClient(url, anonKey, { global: { headers: { Authorization: auth } }, auth: { persistSession: false, autoRefreshToken: false } })
  const { data: u } = await comoUsuario.auth.getUser()
  if (!u?.user) return json({ error: 'Sessão inválida. Entre novamente.' }, 401)

  const body = await req.json().catch(() => ({}))
  const { pedidoId, pdf, arquivo, resumo, manual } = body || {}
  if (typeof pedidoId !== 'string' || typeof pdf !== 'string' || pdf.length > 4_000_000) return json({ error: 'Dados inválidos.' }, 400)
  const bytes = Uint8Array.from(atob(pdf), (c) => c.charCodeAt(0))
  if (String.fromCharCode(...bytes.slice(0, 4)) !== '%PDF') return json({ error: 'Arquivo inválido.' }, 400)

  // só segue se o próprio usuário consegue ler o pedido
  const { data: ped } = await comoUsuario.from('docs').select('id,data').eq('col', 'pedidos').eq('id', pedidoId).maybeSingle()
  if (!ped) return json({ error: 'Pedido não encontrado.' }, 404)
  const o = ped.data || {}
  const agora = Date.now()
  if (!manual && o.emailEnviadoEm) return json({ ok: true, para: [], jaEnviado: true })
  if (manual && o.emailReenviadoEm && agora - new Date(o.emailReenviadoEm).getTime() < 120000) return json({ error: 'Espere 2 minutos para reenviar.' }, 429)

  // destinatários a partir dos cadastros
  const para = new Set<string>()
  const { data: cads } = await admin.from('docs').select('data').eq('col', 'cadastros')
  for (const c of cads || []) {
    const d = c.data || {}
    if (d.tipoCadastro === 'lojista' && d.store_name && d.store_name === o.cliente && emailOk(d.email)) para.add(d.email.trim().toLowerCase())
    if (d.tipoCadastro === 'representante' && o.repId && d.rep_id === o.repId && emailOk(d.email)) para.add(d.email.trim().toLowerCase())
  }
  if (o.repId) {
    const { data: r } = await admin.from('docs').select('data').eq('col', 'reps').eq('id', String(o.repId)).maybeSingle()
    if (emailOk(r?.data?.email)) para.add(r!.data.email.trim().toLowerCase())
  }
  const lista = [...para]
  if (lista.length) {
    const t = nodemailer.createTransport({ host: 'smtp.gmail.com', port: 465, secure: true, auth: { user: gmailUser, pass: gmailPass } })
    const nome = (typeof arquivo === 'string' && /^[\w.-]{1,80}\.pdf$/.test(arquivo)) ? arquivo : `Pedido-${o.numero}.pdf`
    const txt = typeof resumo === 'string' ? resumo.slice(0, 4000) : ''
    await t.sendMail({
      from: `"OUTLINE Confecção" <${gmailUser}>`,
      to: lista.join(','),
      subject: `Pedido #${o.numero} · ${o.cliente || ''}${manual ? '' : ' (novo)'}`,
      text: `${txt}\n\nO pedido completo está no PDF anexo.`,
      html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:24px;color:#0e0e0f">
<p style="font-weight:800;letter-spacing:.04em;font-size:18px;margin:0 0 16px">OUTLINE</p>
<p style="white-space:pre-line;font-size:14px;line-height:1.5">${h(txt)}</p>
<p style="color:#666;font-size:13px">O pedido completo está no PDF anexo.</p></div>`,
      attachments: [{ filename: nome, content: bytes, contentType: 'application/pdf' }],
    })
  }
  const marca = manual ? { emailReenviadoEm: new Date(agora).toISOString() } : { emailEnviadoEm: new Date(agora).toISOString() }
  await admin.from('docs').update({ data: { ...o, ...marca } }).eq('id', ped.id)
  return json({ ok: true, para: lista })
})
