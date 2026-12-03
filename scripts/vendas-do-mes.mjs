/**
 * Mantem a demo com movimento no mes atual: registra algumas vendas ficticias usando clientes e
 * produtos que ja existem, e repoe o estoque de quem ficou baixo. Roda pela Action demo-vendas.yml
 * (dia 1 e dia 15 de cada mes), para o dashboard nunca abrir com "0 vendas no mes".
 *
 * Uso:
 *   SYRE_API_URL=https://syre-7jt3.onrender.com SYRE_EMAIL=... SYRE_SENHA=... node scripts/vendas-do-mes.mjs
 *
 * Requer Node 18+. Nao apaga nada: so adiciona vendas (que geram contas a receber) e entradas de estoque.
 */

const API = process.env.SYRE_API_URL || 'http://localhost:3001';
const EMAIL = process.env.SYRE_EMAIL;
const SENHA = process.env.SYRE_SENHA;
const VENDAS = Number(process.env.SYRE_VENDAS || 4);

if (!EMAIL || !SENHA) {
  console.log('SYRE_EMAIL e SYRE_SENHA nao definidos: nada a fazer.');
  process.exit(0);
}

let token = '';
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const inteiro = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
const aleatorio = (lista) => lista[Math.floor(Math.random() * lista.length)];

async function chamar(method, path, body) {
  const res = await fetch(`${API}/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const texto = await res.text();
  const dados = texto ? JSON.parse(texto) : null;
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status}: ${dados?.error || texto}`);
  return dados;
}

// A API fica em plano gratuito e dorme: tenta o login por ate ~2 minutos enquanto ela acorda.
async function entrar() {
  for (let tentativa = 1; tentativa <= 8; tentativa++) {
    try {
      const login = await chamar('POST', '/auth/login', { email: EMAIL, senha: SENHA });
      token = login.token;
      return;
    } catch (err) {
      if (tentativa === 8 || /-> 4\d\d/.test(err.message)) throw err;
      console.log(`API acordando (tentativa ${tentativa})...`);
      await esperar(15000);
    }
  }
}

async function main() {
  await entrar();
  const clientes = (await chamar('GET', '/clientes')).filter((c) => c.ativo !== false);
  let produtos = (await chamar('GET', '/produtos')).filter((p) => p.ativo !== false);
  if (!clientes.length || !produtos.length) throw new Error('Sem clientes ou produtos: rode scripts/seed-teste.mjs antes.');

  // Repoe quem esta perto do minimo, para as vendas nunca falharem por falta de estoque.
  for (const p of produtos) {
    if (Number(p.estoque_atual) < Number(p.estoque_minimo) + 10) {
      await chamar('POST', `/produtos/${p.id}/estoque`, {
        tipo: 'entrada',
        quantidade: inteiro(40, 80),
        motivo: 'Reposição de fornecedor (dados fictícios da demonstração)',
      });
    }
  }
  produtos = (await chamar('GET', '/produtos')).filter((p) => p.ativo !== false && Number(p.estoque_atual) >= 5);

  for (let i = 0; i < VENDAS; i++) {
    const usados = new Set();
    const itens = [];
    const nItens = Math.min(inteiro(1, 3), produtos.length);
    while (itens.length < nItens) {
      const p = aleatorio(produtos);
      if (usados.has(p.id)) continue;
      usados.add(p.id);
      itens.push({ produto_id: p.id, quantidade: inteiro(1, 3) });
    }
    await chamar('POST', '/vendas', {
      cliente_id: aleatorio(clientes).id,
      itens,
      desconto: Math.random() < 0.3 ? inteiro(1, 15) : 0,
      observacoes: 'Venda fictícia da demonstração (gerada automaticamente)',
    });
  }
  console.log(`${VENDAS} vendas fictícias registradas no mês atual.`);
}

main().catch((err) => {
  console.error('Falhou:', err.message);
  process.exit(1);
});
