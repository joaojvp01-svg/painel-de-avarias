/* Função da Vercel que guarda os dados do painel no Upstash Redis.
   GET  /api/dados              -> { configurado, meta }   (situação da nuvem)
   GET  /api/dados?id=<base>    -> { meta, gz }            (base compactada em gzip, em base64)
   POST /api/dados?acao=senha   -> confere a senha de atualização
   POST /api/dados              -> { id, gz, meta } grava uma base (exige a senha no cabeçalho x-senha)

   Variáveis de ambiente (Vercel › Settings › Environment Variables):
   - KV_REST_API_URL e KV_REST_API_TOKEN (criadas ao conectar o Upstash pela aba Storage)
     ou UPSTASH_REDIS_REST_URL e UPSTASH_REDIS_REST_TOKEN
   - SENHA_ATUALIZACAO: senha para enviar planilhas pelo site */
const crypto = require('crypto');

const BASES = ['ocorrencias', 'itens', 'avarias_cd'];
const PREFIXO = 'painel-avarias:';
const URL_R = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const SENHA = process.env.SENHA_ATUALIZACAO || '';

async function redis(...comandos) {
  const r = await fetch(URL_R.replace(/\/$/, '') + '/pipeline', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify(comandos),
  });
  if (!r.ok) throw new Error('Upstash respondeu ' + r.status);
  const out = await r.json();
  const erro = out.find((x) => x.error);
  if (erro) throw new Error(erro.error);
  return out.map((x) => x.result);
}

function senhaOk(req) {
  if (!SENHA) return false;
  const a = Buffer.from(String(req.headers['x-senha'] || ''));
  const b = Buffer.from(SENHA);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function lerCorpo(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') return JSON.parse(req.body);
  const partes = [];
  for await (const p of req) partes.push(p);
  return JSON.parse(Buffer.concat(partes).toString('utf8') || '{}');
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const json = (status, obj) => res.status(status).json(obj);
  if (!URL_R || !TOKEN) return json(200, { configurado: false, senha: !!SENHA, meta: {} });

  try {
    const id = req.query && req.query.id;
    const acao = req.query && req.query.acao;

    if (req.method === 'GET') {
      if (!id) {
        const [meta] = await redis(['GET', PREFIXO + 'meta']);
        return json(200, { configurado: true, senha: !!SENHA, meta: meta ? JSON.parse(meta) : {} });
      }
      if (!BASES.includes(id)) return json(400, { erro: 'Base desconhecida.' });
      const [gz, meta] = await redis(['GET', PREFIXO + id], ['GET', PREFIXO + 'meta']);
      if (!gz) return json(404, { erro: 'Base ainda não enviada.' });
      return json(200, { meta: (meta ? JSON.parse(meta) : {})[id] || null, gz });
    }

    if (req.method === 'POST') {
      if (!SENHA) return json(403, { erro: 'Defina a variável SENHA_ATUALIZACAO na Vercel para liberar o envio de planilhas.' });
      if (!senhaOk(req)) return json(401, { erro: 'Senha de atualização incorreta.' });
      if (acao === 'senha') return json(200, { ok: true });

      const corpo = await lerCorpo(req);
      if (!BASES.includes(corpo.id)) return json(400, { erro: 'Base desconhecida.' });
      if (typeof corpo.gz !== 'string' || !corpo.gz) return json(400, { erro: 'Dados vazios.' });
      const m = corpo.meta || {};
      const metaBase = {
        atualizado_em: new Date().toISOString(),
        ate: String(m.ate || ''),
        linhas: Number(m.linhas) || 0,
        enviado: String(m.enviado || '').slice(0, 200),
      };
      const [atual] = await redis(['GET', PREFIXO + 'meta']);
      const meta = atual ? JSON.parse(atual) : {};
      meta[corpo.id] = metaBase;
      await redis(['SET', PREFIXO + corpo.id, corpo.gz], ['SET', PREFIXO + 'meta', JSON.stringify(meta)]);
      return json(200, { ok: true, meta: metaBase });
    }

    res.setHeader('Allow', 'GET, POST');
    return json(405, { erro: 'Método não permitido.' });
  } catch (e) {
    console.error(e);
    return json(500, { erro: 'Falha ao acessar o banco de dados: ' + e.message });
  }
};
