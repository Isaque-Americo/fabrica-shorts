// Lê a foto de um cheque (frente) com a IA e devolve os campos para o Contas a receber.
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

const PROMPT = `Você recebe a foto da FRENTE de um cheque brasileiro. Extraia os dados e responda SÓ com JSON neste formato:
{"valor": número em reais (ex.: 1250.50, use o valor numérico do campo "R$"; confira com o valor por extenso; se divergirem, use o por extenso e marque "valor_confere": false),
 "valor_confere": true|false,
 "valor_extenso": "texto do valor por extenso",
 "bom_para": "AAAA-MM-DD" se houver "bom para"/pré-datado escrito, senão null,
 "data_emissao": "AAAA-MM-DD" da data escrita no cheque (cidade, dia de mês de ano), senão null,
 "cidade": "cidade escrita na data" ou null,
 "favorecido": "nome em 'pague a' / 'à ordem de'" ou null,
 "emitente": "nome do titular impresso (correntista)" ou null,
 "cpf_cnpj": "CPF ou CNPJ do titular impresso" ou null,
 "banco_codigo": "3 dígitos", "banco_nome": "nome do banco", "agencia": "número", "conta": "número com dígito", "numero_cheque": "número do cheque",
 "cmc7": "linha CMC-7 do rodapé, só dígitos e símbolos lidos" ou null,
 "legivel": true|false,
 "observacao": "o que estiver ilegível ou duvidoso, em português"}
Use null para o que não conseguir ler. Não invente números. Prefira os dados da linha CMC-7 e dos campos impressos para banco, agência, conta e número do cheque.`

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
    if (!image || typeof image.data !== 'string' || !/^image\/(jpeg|png|webp|heic|heif)$/.test(image.mime || '') || image.data.length > 8_000_000)
      return resp({ error: 'Envie uma foto do cheque (JPG ou PNG).' }, 400)
    const body = JSON.stringify({
      contents: [{ parts: [{ text: PROMPT }, { inline_data: { mime_type: image.mime, data: image.data } }] }],
      generationConfig: { responseMimeType: 'application/json', temperature: 0 },
    })
    let ultimo = 'Falha na IA.'
    for (let rodada = 0; rodada < 2; rodada++) {
      if (rodada) await new Promise((ok) => setTimeout(ok, 2000))
      for (const m of MODELOS) {
        const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
          method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body, signal: AbortSignal.timeout(45000),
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
