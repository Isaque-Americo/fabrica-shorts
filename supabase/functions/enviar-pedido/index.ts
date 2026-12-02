// Envia o pedido por e-mail (relatório em HTML com foto e detalhes de cada produto + PDF anexo)
// para o lojista, o representante e o(s) administrador(es) principal(is).
// Quem chama precisa estar logado e conseguir ler o pedido (a leitura usa o login dele, então o RLS vale).
// Destinatários vêm SÓ dos cadastros (nunca do navegador): não dá para usar para mandar e-mail a terceiros.
// Envio automático (manual=false) só uma vez por pedido; reenvio manual no máximo 1 a cada 2 minutos.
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
const gmailUser = Deno.env.get('GMAIL_USER') || ''
const gmailPass = (Deno.env.get('GMAIL_APP_PASSWORD') || '').replace(/\s+/g, '')
const emailOk = (e: unknown) => typeof e === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim()) && !e.trim().endsWith('@fabrica.interno')
const h = (s: unknown) => String(s ?? '').replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c] as string))
const brl = (n: number) => (+n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const dataBR = (s: unknown) => String(s || '').slice(0, 10).split('-').reverse().join('/')
const SZ = ['P', 'M', 'G', 'GG', 'G1', 'G2', 'G3', 'G4']
const PAG: Record<string, string> = { pix: 'Pix (à vista) — 5% de desconto', transferencia: 'Transferência bancária', boleto: 'Boleto', cheque: 'Cheque' }
const foto = (n: unknown) => n ? `${url}/storage/v1/object/public/produtos/${encodeURIComponent(String(n))}` : ''

async function emailsAdmins() {
  const { data } = await admin.from('user_profiles').select('user_id,contact_email').eq('role', 'admin').eq('is_principal', true)
  const out: string[] = []
  for (const p of data || []) {
    if (emailOk(p.contact_email)) { out.push(String(p.contact_email).trim().toLowerCase()); continue }
    const { data: u } = await admin.auth.admin.getUserById(p.user_id)
    if (emailOk(u?.user?.email)) out.push(String(u!.user!.email).toLowerCase())
  }
  return out
}

// relatório em HTML (tabelas e estilos inline: é o que funciona em Gmail, Outlook e celular)
function relatorio(o: any, prods: Record<string, any>, repNome: string) {
  const grupos: Record<string, { p: any; desc: string; cores: Record<string, Record<string, number>>; pecas: number; valor: number }> = {}
  for (const i of o.itens || []) {
    const k = String(i.prodId || i.desc)
    const g = grupos[k] = grupos[k] || { p: prods[i.prodId] || {}, desc: i.desc || '', cores: {}, pecas: 0, valor: 0 }
    const c = g.cores[i.cor || '—'] = g.cores[i.cor || '—'] || {}
    c[i.tam] = (c[i.tam] || 0) + (+i.qtd || 0)
    g.pecas += +i.qtd || 0; g.valor += (+i.qtd || 0) * (+i.preco || 0)
  }
  const sub = (o.itens || []).reduce((a: number, i: any) => a + (+i.qtd || 0) * (+i.preco || 0), 0)
  const pecas = (o.itens || []).reduce((a: number, i: any) => a + (+i.qtd || 0), 0)
  const desc = +o.desc || 0
  const linhaInfo = (rot: string, val: string) => `<td style="padding:0 18px 10px 0;vertical-align:top"><div style="font-size:12px;color:#777">${rot}</div><div style="font-size:15px;font-weight:700;color:#0e0e0f">${val}</div></td>`
  const blocos = Object.values(grupos).map((g) => {
    const p = g.p, v = p.vit || {}
    const img = foto((Array.isArray(p.fotosExtra) && p.fotosExtra[0]) || p.imgF)
    const tams = SZ.filter((t) => Object.values(g.cores).some((c) => c[t]))
    const det = [v.tecido, v.comp, v.modelagem].filter(Boolean).map((x) => h(x)).join('<br>')
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e6e6e3;border-radius:12px;margin:0 0 14px;background:#fff"><tr>
${img ? `<td width="120" style="padding:14px;vertical-align:top"><img src="${img}" width="110" alt="${h(p.ref || '')}" style="display:block;width:110px;height:auto;border-radius:8px;background:#ececea"></td>` : ''}
<td style="padding:14px 14px 14px ${img ? '0' : '14px'};vertical-align:top">
<div style="font-size:12px;color:#f97316;font-weight:700;letter-spacing:.04em">REF. ${h(p.ref || String(g.desc).split(' ')[0])}</div>
<div style="font-size:17px;font-weight:800;color:#0e0e0f;margin:2px 0 6px">${h(p.nome || g.desc)}</div>
${det ? `<div style="font-size:13px;color:#555;line-height:1.45;margin:0 0 10px">${det}</div>` : ''}
<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:13px">
<tr><td style="padding:4px 10px 4px 0;color:#777">Cor</td>${tams.map((t) => `<td style="padding:4px 8px;color:#777;text-align:center">${t}</td>`).join('')}</tr>
${Object.entries(g.cores).map(([cor, q]) => `<tr><td style="padding:4px 10px 4px 0;font-weight:600;border-top:1px solid #eee">${h(cor)}</td>${tams.map((t) => `<td style="padding:4px 8px;text-align:center;border-top:1px solid #eee">${q[t] || ''}</td>`).join('')}</tr>`).join('')}
</table>
<div style="font-size:13px;color:#555;margin-top:8px">${g.pecas} peças · <b style="color:#0e0e0f">${brl(g.valor)}</b></div>
</td></tr></table>`
  }).join('')
  return `<!doctype html><html><body style="margin:0;background:#f4f4f2;font-family:Arial,Helvetica,sans-serif;color:#0e0e0f">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f2"><tr><td align="center" style="padding:20px 10px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:620px">
<tr><td style="background:#0e0e0f;border-radius:14px 14px 0 0;padding:20px 22px"><table role="presentation" width="100%"><tr>
<td style="color:#fff;font-size:22px;font-weight:800;letter-spacing:.03em">OUTLINE</td>
<td align="right" style="color:#f97316;font-size:16px;font-weight:700">Pedido #${h(o.numero)}</td></tr></table></td></tr>
<tr><td style="background:#fff;padding:20px 22px 8px">
<div style="font-size:20px;font-weight:800;margin:0 0 4px">Pedido ${o.status && o.status !== 'Pendente' ? h(o.status).toLowerCase() : 'recebido'}</div>
<div style="font-size:14px;color:#555;margin:0 0 16px">${o.status === 'Pendente' || !o.status ? 'O pedido chegou à fábrica e está aguardando aprovação.' : 'Situação atual: ' + h(o.status) + '.'}</div>
<table role="presentation" cellpadding="0" cellspacing="0"><tr>${linhaInfo('Cliente', h(o.cliente || '—'))}${linhaInfo('Representante', h(repNome || '—'))}</tr>
<tr>${linhaInfo('Data', dataBR(o.data))}${linhaInfo('Pagamento', h((PAG[o.pag] || 'não informado').split(' — ')[0]))}${o.prazo ? linhaInfo('Prazo de entrega', dataBR(o.prazo)) : ''}</tr></table>
</td></tr>
<tr><td style="background:#f4f4f2;padding:16px 0 2px">${blocos}</td></tr>
<tr><td style="background:#fff;border-radius:0 0 14px 14px;padding:18px 22px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px">
<tr><td style="color:#555;padding:3px 0">Peças</td><td align="right">${pecas}</td></tr>
${desc ? `<tr><td style="color:#555;padding:3px 0">Subtotal</td><td align="right">${brl(sub)}</td></tr><tr><td style="color:#555;padding:3px 0">Desconto Pix</td><td align="right">− ${brl(desc)}</td></tr>` : ''}
<tr><td style="font-size:18px;font-weight:800;padding:8px 0 0">Total</td><td align="right" style="font-size:20px;font-weight:800;color:#f97316;padding:8px 0 0">${brl(sub - desc)}</td></tr></table>
<p style="margin:18px 0 6px"><a href="${APP}" style="display:inline-block;background:#f97316;color:#0e0e0f;padding:12px 18px;border-radius:10px;text-decoration:none;font-weight:700">Abrir no app</a></p>
<p style="font-size:12px;color:#888;margin:10px 0 0">O pedido completo também está no PDF anexo.</p>
</td></tr>
<tr><td align="center" style="font-size:11px;color:#999;padding:14px">OUTLINE Confecção</td></tr>
</table></td></tr></table></body></html>`
}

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

  const { data: ped } = await comoUsuario.from('docs').select('id,data').eq('col', 'pedidos').eq('id', pedidoId).maybeSingle()
  if (!ped) return json({ error: 'Pedido não encontrado.' }, 404)
  const o = ped.data || {}
  const agora = Date.now()
  if (!manual && o.emailEnviadoEm) return json({ ok: true, para: [], jaEnviado: true })
  if (manual && o.emailReenviadoEm && agora - new Date(o.emailReenviadoEm).getTime() < 120000) return json({ error: 'Espere 2 minutos para reenviar.' }, 429)

  // destinatários: loja (pelo nome do cliente), representante (cadastro e aba Representantes) e admin(s)
  const para = new Set<string>()
  const { data: cads } = await admin.from('docs').select('data').eq('col', 'cadastros')
  for (const c of cads || []) {
    const d = c.data || {}
    if (d.tipoCadastro === 'lojista' && d.store_name && d.store_name === o.cliente && emailOk(d.email)) para.add(d.email.trim().toLowerCase())
    if (d.tipoCadastro === 'representante' && o.repId && d.rep_id === o.repId && emailOk(d.email)) para.add(d.email.trim().toLowerCase())
  }
  let repNome = o.repNome || ''
  if (o.repId) {
    const { data: r } = await admin.from('docs').select('data').eq('col', 'reps').eq('id', String(o.repId)).maybeSingle()
    if (emailOk(r?.data?.email)) para.add(r!.data.email.trim().toLowerCase())
    repNome = r?.data?.nome || repNome
  }
  for (const e of await emailsAdmins()) para.add(e)

  // dados dos produtos do pedido (foto, tecido, composição, modelagem)
  const ids = [...new Set((o.itens || []).map((i: any) => String(i.prodId || '')).filter(Boolean))]
  const prods: Record<string, any> = {}
  if (ids.length) { const { data: ps } = await admin.from('docs').select('id,data').eq('col', 'produtos').in('id', ids); for (const p of ps || []) prods[p.id] = p.data || {} }

  const lista = [...para]
  if (lista.length) {
    const t = nodemailer.createTransport({ host: 'smtp.gmail.com', port: 465, secure: true, auth: { user: gmailUser, pass: gmailPass } })
    const nome = (typeof arquivo === 'string' && /^[\w.-]{1,80}\.pdf$/.test(arquivo)) ? arquivo : `Pedido-${o.numero}.pdf`
    const txt = typeof resumo === 'string' ? resumo.slice(0, 4000) : `Pedido #${o.numero} · ${o.cliente || ''}`
    await t.sendMail({
      from: `"OUTLINE Confecção" <${gmailUser}>`,
      to: lista.join(','),
      subject: `Pedido #${o.numero} · ${o.cliente || ''}${manual ? '' : ' (novo)'}`,
      text: `${txt}\n\nO pedido completo está no PDF anexo.\n${APP}`,
      html: relatorio(o, prods, repNome),
      attachments: [{ filename: nome, content: bytes, contentType: 'application/pdf' }],
    })
  }
  const marca = manual ? { emailReenviadoEm: new Date(agora).toISOString() } : { emailEnviadoEm: new Date(agora).toISOString() }
  await admin.from('docs').update({ data: { ...o, ...marca } }).eq('id', ped.id)
  return json({ ok: true, para: lista })
})
