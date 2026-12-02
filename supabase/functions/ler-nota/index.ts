// Lê a nota fiscal de um fornecedor (foto ou PDF do DANFE) com a IA e devolve fornecedor, itens, totais e duplicatas.
// Só admin com permissão de mexer no Financeiro. O prompt é fixo aqui (o navegador só manda a imagem).
import { createClient } from 'npm:@supabase/supabase-js@2.45.4'

const ORIGIN = 'https://isaque-americo.github.io'
const cors = {
  'Access-Control-Allow-Origin': ORIGIN,
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Vary': 'Origin',
}
const resp = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
const MODELOS = (Deno.env.get('GEMINI_MODELOS') || 'gemini-3.5-flash,gemini-flash-latest,gemini-flash-lite-latest').split(',')

const PROMPT = `Você recebe a nota fiscal de compra de um FORNECEDOR (DANFE de NF-e, NFC-e, nota de serviço ou cupom), em foto ou PDF. Interprete TODOS os dados e responda SÓ com JSON:
{"tipo_documento": "NF-e"|"NFS-e"|"NFC-e"|"cupom"|"outro",
 "numero": "número da nota", "serie": "série" ou null, "chave": "chave de acesso com 44 dígitos, só números" ou null,
 "data_emissao": "AAAA-MM-DD", "natureza_operacao": texto ou null,
 "emitente": {"razao_social": "", "nome_fantasia": null, "cnpj": "", "ie": null, "endereco": null, "municipio": null, "uf": null, "telefone": null},
 "destinatario": {"nome": "", "cnpj_cpf": ""},
 "itens": [{"codigo": "código do produto no fornecedor", "descricao": "descrição completa", "ncm": "8 dígitos" , "cfop": "4 dígitos", "unidade": "MT|KG|UN|PC|RL|CX...", "quantidade": número, "valor_unitario": número, "valor_total": número,
   "interpretacao": {"tipo": "tecido"|"aviamento"|"embalagem"|"servico"|"maquina"|"outro", "material": "ex.: tactel, malha, elástico, linha, botão" ou null, "cor": null, "composicao": "ex.: 100% poliamida" ou null, "gramatura": número g/m² ou null, "largura_m": número ou null}}],
 "totais": {"produtos": número, "frete": número, "seguro": número, "desconto": número, "outras_despesas": número, "ipi": número, "icms": número, "icms_st": número, "total_nota": número},
 "duplicatas": [{"numero": "001", "vencimento": "AAAA-MM-DD", "valor": número}],
 "forma_pagamento": "boleto"|"pix"|"cartao"|"dinheiro"|"a_vista"|"a_prazo"|null,
 "informacoes_complementares": texto ou null,
 "legivel": true|false,
 "observacao": "o que estiver ilegível ou duvidoso, em português"}
Números em formato JSON (ponto decimal). Use null/0 para o que não existir. Não invente: se não ler um número, use null e explique em observacao.
Em "interpretacao", use a descrição do item para identificar o material (tecido, elástico, linha, etiqueta, embalagem…), cor, composição, gramatura e largura quando aparecerem.`

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return resp({ error: 'Método não permitido.' }, 405)
  const origin = req.headers.get('origin')
  if (origin && origin !== ORIGIN) return resp({ error: 'Origem não autorizada.' }, 403)
  try {
    const key = Deno.env.get('GEMINI_API_KEY')
    if (!key) return resp({ error: 'Chave da IA não configurada.' }, 500)
    const authorization = req.headers.get('authorization') || ''
    if (!authorization.startsWith('Bearer ')) return resp({ error: 'Sessão necessária.' }, 401)
    const comoUsuario = createClient(Deno.env.get('SUPABASE_URL') || '', Deno.env.get('SUPABASE_ANON_KEY') || '', {
      global: { headers: { Authorization: authorization } },
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    })
    const { data: sessao } = await comoUsuario.auth.getUser(authorization.slice(7))
    if (!sessao?.user) return resp({ error: 'Sessão inválida ou expirada.' }, 401)
    const { data: pode, error: podeError } = await comoUsuario.rpc('pode_eu', { area: 'financeiro', acao: 'mexer' })
    if (podeError) return resp({ error: 'Não foi possível validar a permissão.' }, 500)
    if (pode !== true) return resp({ error: 'Você não tem permissão para mexer no Financeiro.' }, 403)

    const { image } = await req.json().catch(() => ({}))
    if (!image || typeof image.data !== 'string' || !/^(image\/(jpeg|png|webp|heic|heif)|application\/pdf)$/.test(image.mime || '') || image.data.length > 14_000_000)
      return resp({ error: 'Envie a foto ou o PDF da nota.' }, 400)
    const body = JSON.stringify({
      contents: [{ parts: [{ text: PROMPT }, { inline_data: { mime_type: image.mime, data: image.data } }] }],
      generationConfig: { responseMimeType: 'application/json', temperature: 0 },
    })
    let ultimo = 'Falha na IA.'
    for (let rodada = 0; rodada < 2; rodada++) {
      if (rodada) await new Promise((ok) => setTimeout(ok, 2000))
      for (const m of MODELOS) {
        const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
          method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body, signal: AbortSignal.timeout(90000),
        }).catch((e) => { ultimo = String(e?.message || e); return null })
        if (!r) continue
        const j: any = await r.json().catch(() => null)
        if (r.ok) {
          const txt = (j?.candidates?.[0]?.content?.parts || []).map((p: { text?: string; thought?: boolean }) => (p.thought ? '' : p.text || '')).join('')
            .replace(/^\s*```(json)?|```\s*$/g, '').trim()
          try { return resp({ result: JSON.parse(txt) }) } catch { ultimo = 'Resposta inválida da IA.'; continue }
        }
        ultimo = j?.error?.message || `HTTP ${r.status}`
        if (r.status === 429 || r.status === 404 || r.status >= 500 || /high demand|overloaded|no longer available/i.test(ultimo)) continue
        return resp({ error: ultimo }, 502)
      }
    }
    return resp({ error: ultimo }, 502)
  } catch (e) {
    return resp({ error: String((e as Error)?.message || e) }, 500)
  }
})
