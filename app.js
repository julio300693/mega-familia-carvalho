const $ = (s) => document.querySelector(s);
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const num = (n) => String(n).padStart(2, '0');
const bolas = (j) => `<div class="bolas">${j.map((n) => `<span>${num(n)}</span>`).join('')}</div>`;
const ico = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;

const ABAS = [
  ['jogos', 'Jogos', 'M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01'],
  ['comprovantes', 'Comprovantes', 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6'],
  ['numeros', 'Números', 'M4 17L17 4M14 4h3v3M4 7l13 13M14 20h3v-3'],
  ['admin', 'Admin', 'M12 3l8 3v6c0 5-3.5 8-8 9-4.500-1-8-4-8-9V6z'],
];

let login = JSON.parse(sessionStorage.getItem('mega') || localStorage.getItem('mega') || 'null');
let D = null; // estado vindo do banco
let filtro = 'todos';
let abertas; // famílias expandidas na lista; começa só com a de quem entrou
let modo = 'espalhado';
const marcados = new Set();

async function rpc(fn, args) {
  const r = await fetch(`${CFG.url}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: CFG.key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_nome: login.nome, p_senha: login.senha, ...args }),
  }).catch(() => { throw new Error('Sem conexão. Confira a internet e tente de novo.'); });
  const texto = await r.text();
  const corpo = texto ? JSON.parse(texto) : null;
  if (!r.ok) throw new Error(corpo?.message || 'Não deu certo. Tente de novo.');
  return corpo;
}

const carregar = async () => { D = await rpc('estado'); };
const pessoa = (id) => D.pessoas.find((p) => p.id === id);
const familiaDe = (jogo) => pessoa(jogo.pessoa_id).familia_id;

function recado(texto, erro) {
  $('#recado')?.remove();
  const p = document.createElement('p');
  p.id = 'recado';
  p.className = erro ? 'aviso' : 'aviso info';
  p.setAttribute('role', erro ? 'alert' : 'status');
  p.textContent = texto;
  document.body.append(p);
  setTimeout(() => p.remove(), 6000);
}

// Faz a ação, recarrega e redesenha. Em erro, a tela fica como está (o texto digitado não se perde).
async function fazer(fn, args, ok, botao) {
  if (botao) botao.disabled = true;
  try {
    await rpc(fn, args);
    await carregar();
    desenhar();
    if (ok) recado(ok);
    return true;
  } catch (e) {
    recado(e.message, true);
    if (botao) botao.disabled = false;
    else desenhar();
    return false;
  }
}
const admin = (acao, dados, ok, botao) => fazer('admin', { p_acao: acao, p_dados: dados }, ok, botao);

function telaEntrada(erro = '') {
  $('#app').innerHTML = `<div class="entrada">
    <div class="cartao hero"><h1>Mega da Família Carvalho</h1><p class="suave">Os jogos da Virada, todos num lugar só.</p></div>
    <form class="cartao" id="entrar">
      <label>Nome<input name="nome" autocomplete="username" required></label>
      <label>Senha<input name="senha" type="password" autocomplete="current-password" autocapitalize="none" required></label>
      ${erro ? `<p class="aviso" role="alert">${esc(erro)}</p>` : ''}
      <button class="botao">Entrar</button>
    </form></div>`;
}

function telaSenha() {
  $('#app').innerHTML = `<div class="entrada">
    <div class="cartao hero"><h1>Crie a sua senha</h1><p class="suave">A que você usou é provisória.</p></div>
    <form class="cartao" id="trocar">
      <label>Senha nova (8 caracteres ou mais)<input name="nova" type="password" autocomplete="new-password" minlength="8" required></label>
      <label>Repita a senha nova<input name="repetida" type="password" autocomplete="new-password" minlength="8" required></label>
      <button class="botao">Salvar senha</button>
      <button type="button" class="botao secundario" data-acao="sair">Sair</button>
    </form></div>`;
}

const faixa = (q) => (q > 70 ? ['ok', 'quente'] : q > 30 ? ['alerta', 'morno'] : ['fria', 'frio']);

function nota(jogo) {
  const q = quentura(jogo);
  return `<button type="button" class="etiqueta nota ${faixa(q)[0]}" data-nota="${jogo.join(',')}" aria-label="Nota de quentura ${q}%, jogo ${faixa(q)[1]}. Entenda">${q}%<span aria-hidden="true">i</span></button>`;
}

function explicar(jogo) {
  const q = quentura(jogo);
  $('#visor-conteudo').innerHTML = `<div class="cartao">
    <h2>Quentura deste jogo: ${q}% (${faixa(q)[1]})</h2>
    ${bolas(jogo)}
    <p>Mede quanto estes 6 números saíram nos últimos 550 sorteios (31/12/2022 a 15/12/2026):</p>
    <p class="suave">${jogo.map((n) => `${num(n)} saiu ${saiu(n)} vezes`).join(', ')}.</p>
    <p class="suave">Até 30% é frio (vermelho), de 31% a 70% é morno (amarelo), de 71% para cima é quente (verde).</p>
    <p class="aviso info">Não é a chance de ganhar. Todo jogo de 6 números, verde ou vermelho, tem a mesma chance na Sena: 1 em 50.063.860.</p></div>`;
  $('#visor').showModal();
}

function abaJogos() {
  const distintos = new Set(D.jogos.map((j) => j.numeros.join())).size;
  const daMinha = D.jogos.filter((j) => familiaDe(j) === D.eu.familia_id).length;
  const etiqueta = (j) => {
    const p = parecido(j.numeros, D.jogos.filter((o) => o.id !== j.id));
    if (!p) return '';
    const dono = esc(pessoa(p.jogo.pessoa_id).nome);
    return `<span class="etiqueta alerta">${p.iguais === 6 ? `Repetido com ${dono}` : `${p.iguais} iguais a um de ${dono}`}</span>`;
  };
  const visivel = (j) => filtro === 'todos' || (filtro === 'familia' ? familiaDe(j) === D.eu.familia_id : j.pessoa_id === D.eu.id);
  abertas ??= new Set([D.eu.familia_id]);
  const lista = D.familias.map((f) => {
    const jogos = D.jogos.filter((j) => familiaDe(j) === f.id);
    const mostrar = jogos.filter(visivel);
    if (filtro !== 'todos' && f.id !== D.eu.familia_id) return '';
    const parentes = D.pessoas.filter((p) => p.familia_id === f.id);
    return `<details class="familia" data-familia="${f.id}" ${abertas.has(f.id) ? 'open' : ''}><summary><h2>${esc(f.nome)}, ${jogos.length} de 15</h2>
        <span class="etiqueta ${f.pago ? 'ok' : 'alerta'}">${f.pago ? 'Pix recebido' : 'Pix pendente'}</span></summary>
      ${mostrar.map((j) => `<article class="item">
        <div class="linha"><strong>${esc(pessoa(j.pessoa_id).nome)}</strong>${etiqueta(j)}${nota(j.numeros)}</div>
        ${bolas(j.numeros)}
        ${(D.eu.admin || j.pessoa_id === D.eu.id) && parentes.length > 1 ? `<select data-jogo="${j.id}" aria-label="Passar este jogo para outra pessoa">
          <option value="">Passar para outra pessoa</option>
          ${parentes.filter((p) => p.id !== j.pessoa_id).map((p) => `<option value="${p.id}">${esc(p.nome)}</option>`).join('')}</select>` : ''}
        ${D.eu.admin ? `<div class="linha"><span></span><button type="button" class="perigo" data-acao="del_jogo" data-id="${j.id}">Apagar jogo</button></div>` : ''}
      </article>`).join('') || '<p class="suave">Nenhum jogo aqui ainda.</p>'}</details>`;
  }).join('');

  return `<div class="cartao hero">
      <p class="suave">Jogos cadastrados</p>
      <p class="grande">${D.jogos.length} de ${D.familias.length * 15}</p>
      <p class="suave">${distintos ? `Chance da família na Sena: 1 em ${Math.round(50063860 / distintos).toLocaleString('pt-BR')}` : 'Os jogos aparecem aqui quando o Julio lançar.'}</p>
      ${D.familias.map((f) => {
        const q = D.jogos.filter((j) => familiaDe(j) === f.id).length;
        return `<div class="barra"><span>${esc(f.nome.replace('Família ', ''))}</span><progress max="15" value="${q}" aria-label="${esc(f.nome)}"></progress><span>${q}/15</span></div>`;
      }).join('')}
    </div>
    <div class="cartao">
      <h2>${daMinha < 15 ? 'Lance os seus jogos' : 'Sua família já completou'}</h2>
      <p>${daMinha < 15 ? `Sua família tem ${daMinha} de 15. ${15 - daMinha === 1 ? 'Falta 1' : `Faltam ${15 - daMinha}`}.` : 'Os 15 jogos já estão lançados.'}</p>
      ${daMinha < 15 ? '<a class="botao" href="#numeros">Marcar um jogo</a>' : ''}
    </div>
    ${segmentado('filtro', filtro, [['todos', 'Todos'], ['familia', 'Minha família'], ['meus', 'Meus']])}
    ${lista}`;
}

const segmentado = (nome, valor, opcoes) => `<div class="segmentado">${opcoes.map(([v, r]) =>
  `<button type="button" data-${nome}="${v}" aria-pressed="${v === valor}">${r}</button>`).join('')}</div>`;

function abaComprovantes() {
  return `${D.comprovantes.map((c) => `<article class="item">
      <div class="linha"><strong>${esc(c.titulo)}</strong></div>
      <button type="button" class="botao secundario" data-acao="ver" data-id="${c.id}">Ver comprovante</button>
      ${D.eu.admin ? `<button type="button" class="perigo" data-acao="del_comprovante" data-id="${c.id}">Apagar comprovante</button>` : ''}
    </article>`).join('') || '<p class="suave">Os comprovantes aparecem aqui depois que os jogos forem feitos na lotérica.</p>'}
    ${D.eu.admin ? `<form class="cartao" id="comprovante">
      <label>Título<input name="titulo" placeholder="Ex.: Família Marcos, 15 jogos" required></label>
      <label>Foto ou PDF<input name="arquivo" type="file" accept="image/*,application/pdf" required></label>
      <button class="botao">Enviar comprovante</button></form>` : ''}`;
}

function abaNumeros() {
  const quentes = Object.entries(vezes(SORTEIOS)).sort((a, b) => b[1] - a[1]).slice(0, 6);
  return `<div class="cartao">
      <h2>Marque 6 números</h2>
      <div class="volante">${Array.from({ length: 60 }, (_, i) =>
        `<button type="button" data-n="${i + 1}" aria-pressed="${marcados.has(i + 1)}">${num(i + 1)}</button>`).join('')}</div>
      <div id="resumo" role="status">${resumo()}</div>
    </div>
    <div class="cartao">
      <h2>Ou deixe o site escolher</h2>
      ${segmentado('modo', modo, [['espalhado', 'Espalhado'], ['quentes', 'Quentes']])}
      <p class="suave">${modo === 'quentes'
        ? `Puxa mais os que saíram nos últimos 25 sorteios. Os campeões: ${quentes.map(([n, q]) => `${num(n)} (${q}x)`).join(', ')}.`
        : 'Evita datas, sequências e finais iguais, que muita gente marca, e usa números que sua família ainda usou pouco.'}</p>
      <button type="button" class="botao secundario" data-acao="gerar">Escolher 6 para mim</button>
    </div>
    <p class="suave">É sorte: nenhum método faz um número sair mais. Todo jogo de 6 números tem a mesma chance.</p>`;
}

const escolhidos = () => [...marcados].sort((a, b) => a - b);

function avisoDoJogo() {
  const p = marcados.size === 6 && parecido(escolhidos(), D.jogos);
  if (!p) return '';
  const dono = pessoa(p.jogo.pessoa_id).nome;
  return p.iguais === 6 ? `Esse jogo já existe: está com ${dono}.`
    : `Muito parecido: ${p.iguais} números iguais a um jogo de ${dono} (${p.jogo.numeros.map(num).join(' ')}).`;
}

function resumo() {
  const aviso = avisoDoJogo();
  return `<p class="suave">${marcados.size} de 6 marcados</p>
    ${marcados.size ? bolas(escolhidos()) : ''}
    ${marcados.size === 6 ? `<div class="linha"><span class="suave">Quentura deste jogo</span>${nota(escolhidos())}</div>` : ''}
    ${aviso ? `<p class="aviso">${esc(aviso)}</p>` : ''}
    <button type="button" class="botao" data-acao="lancar" ${marcados.size === 6 ? '' : 'disabled'}>Lançar este jogo</button>
    ${marcados.size ? '<button type="button" class="botao secundario" data-acao="limpar">Limpar</button>' : ''}`;
}

// Atualiza só o volante, sem redesenhar a tela (não perde a rolagem nem o foco).
function atualizarVolante() {
  document.querySelectorAll('.volante button').forEach((b) => b.setAttribute('aria-pressed', marcados.has(+b.dataset.n)));
  $('#resumo').innerHTML = resumo();
}

function abaAdmin() {
  const opcoes = D.familias.map((f) => `<optgroup label="${esc(f.nome)}">${D.pessoas.filter((p) => p.familia_id === f.id)
    .map((p) => `<option value="${p.id}">${esc(p.nome)}</option>`).join('')}</optgroup>`).join('');
  return `<form class="cartao" id="add_jogos"><h2>Lançar jogos</h2>
      <label>De quem<select name="pessoa_id" required><option value="">Escolha</option>${opcoes}</select></label>
      <label>Um jogo por linha<textarea name="jogos" rows="5" placeholder="04 11 23 35 48 59" required></textarea></label>
      <button class="botao">Salvar jogos</button></form>
    <div class="cartao"><h2>Pix recebido (R$ 90)</h2>${D.familias.map((f) =>
      `<label class="marcar">${esc(f.nome)}<input type="checkbox" data-pago="${f.id}" ${f.pago ? 'checked' : ''}></label>`).join('')}</div>
    <form class="cartao" id="add_pessoa"><h2>Novo usuário</h2>
      <label>Nome<input name="nome" required></label>
      <label>Família<select name="familia_id">${D.familias.map((f) => `<option value="${f.id}">${esc(f.nome)}</option>`).join('')}</select></label>
      <p class="suave">Entra com o nome e a senha mega2026.</p>
      <button class="botao">Criar usuário</button></form>
    <div class="cartao"><h2>Usuários</h2>${D.pessoas.filter((p) => p.id !== D.eu.id).map((p) =>
      `<div class="linha"><strong>${esc(p.nome)}</strong><button type="button" class="perigo" data-acao="del_pessoa" data-id="${p.id}">Remover</button></div>`).join('')}</div>`;
}

function desenhar() {
  if (D.eu.trocar_senha) return telaSenha();
  const abas = ABAS.filter(([a]) => a !== 'admin' || D.eu.admin);
  const aba = abas.find(([a]) => `#${a}` === location.hash)?.[0] || 'jogos';
  const corpo = { jogos: abaJogos, comprovantes: abaComprovantes, numeros: abaNumeros, admin: abaAdmin }[aba]();
  const escuro = document.documentElement.dataset.tema === 'escuro';
  $('#app').innerHTML = `<header>
      <span class="avatar" aria-hidden="true">${esc(D.eu.nome[0])}</span>
      <div><h1>Olá, ${esc(D.eu.nome)}</h1><p class="suave">Mega da Virada 2026</p></div>
      <button type="button" class="redondo" data-acao="tema" aria-label="Tema escuro" aria-pressed="${escuro}">${ico('M21 13A9 9 0 1111 3a7 7 0 0010 10z')}</button>
      <button type="button" class="redondo" data-acao="sair" aria-label="Sair">${ico('M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10')}</button>
    </header>
    <main>${corpo}</main>
    <nav><div>${abas.map(([a, rotulo, d]) => `<a href="#${a}" ${a === aba ? 'aria-current="page"' : ''}>${ico(d)}${rotulo}</a>`).join('')}</div></nav>`;
}

// Fotos do celular são grandes: reduz para no máximo 1600 px antes de guardar.
async function paraDataURL(arquivo) {
  const ler = (b) => new Promise((ok, erro) => {
    const r = new FileReader();
    r.onload = () => ok(r.result);
    r.onerror = erro;
    r.readAsDataURL(b);
  });
  if (arquivo.type === 'application/pdf') {
    if (arquivo.size > 3e6) throw new Error('PDF grande demais (máximo 3 MB)');
    return ler(arquivo);
  }
  const img = await createImageBitmap(arquivo).catch(() => { throw new Error('Não consegui abrir essa imagem. Mande em JPG ou PNG.'); });
  const k = Math.min(1, 1600 / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = img.width * k;
  c.height = img.height * k;
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.8);
}

async function verComprovante(id, botao) {
  botao.disabled = true;
  try {
    const dados = await rpc('ver_comprovante', { p_id: id });
    const url = URL.createObjectURL(await (await fetch(dados)).blob());
    $('#visor-conteudo').innerHTML = dados.startsWith('data:application/pdf')
      ? `<p><a href="${url}" download="comprovante.pdf">Baixar o PDF</a></p><iframe src="${url}" title="Comprovante"></iframe>`
      : `<img src="${url}" alt="Comprovante do jogo">`;
    $('#visor').showModal();
  } catch (e) {
    recado(e.message, true);
  }
  botao.disabled = false;
}

async function entrar(nome, senha) {
  login = { nome, senha };
  await carregar();
  // a senha do administrador não fica guardada depois de fechar o navegador
  (D.eu.admin ? sessionStorage : localStorage).setItem('mega', JSON.stringify(login));
  desenhar();
}

function sair() {
  sessionStorage.removeItem('mega');
  localStorage.removeItem('mega');
  login = D = null;
  marcados.clear();
  filtro = 'todos';
  abertas = undefined;
  telaEntrada();
}

document.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const form = ev.target;
  const botao = form.querySelector('button');
  const f = Object.fromEntries(new FormData(form));
  botao.disabled = true;
  try {
    if (form.id === 'entrar') await entrar(f.nome.trim(), f.senha.trim());
    if (form.id === 'trocar') {
      const nova = f.nova.trim();
      if (nova !== f.repetida.trim()) throw new Error('As duas senhas não são iguais');
      await rpc('trocar_senha', { p_nova: nova });
      await entrar(login.nome, nova);
      recado('Senha trocada');
    }
    if (form.id === 'add_jogos') {
      const jogos = lerJogos(f.jogos);
      await admin('add_jogos', { pessoa_id: +f.pessoa_id, jogos }, `${jogos.length} jogo(s) salvo(s)`, botao);
    }
    if (form.id === 'add_pessoa') await admin('add_pessoa', { nome: f.nome, familia_id: +f.familia_id }, 'Usuário criado', botao);
    if (form.id === 'comprovante') {
      await admin('add_comprovante', { titulo: f.titulo, arquivo: await paraDataURL(f.arquivo) }, 'Comprovante enviado', botao);
    }
  } catch (e) {
    if (form.id === 'entrar') telaEntrada(e.message);
    else { recado(e.message, true); botao.disabled = false; }
  }
});

// "toggle" não sobe na árvore, por isso o true (captura).
document.addEventListener('toggle', (ev) => {
  const id = +ev.target.dataset.familia;
  if (id) abertas?.[ev.target.open ? 'add' : 'delete'](id);
}, true);

document.addEventListener('change', async (ev) => {
  const el = ev.target;
  if (el.dataset.jogo && el.value) {
    const nome = el.selectedOptions[0].textContent;
    if (!confirm(`Passar este jogo para ${nome}?`)) { el.value = ''; return; }
    await fazer('passar_jogo', { p_jogo: +el.dataset.jogo, p_pessoa: +el.value }, `Jogo passado para ${nome}`);
  }
  if (el.dataset.pago) await admin('pago', { id: +el.dataset.pago, pago: el.checked });
});

document.addEventListener('click', async (ev) => {
  const b = ev.target.closest('button');
  if (!b) return;
  const { acao, id, filtro: novoFiltro, modo: novoModo } = b.dataset;
  if (novoFiltro) { filtro = novoFiltro; desenhar(); }
  if (novoModo) { modo = novoModo; desenhar(); }
  if (b.dataset.nota) explicar(b.dataset.nota.split(',').map(Number));
  if (acao === 'sair') sair();
  if (acao === 'fechar') $('#visor').close();
  if (acao === 'ver') await verComprovante(+id, b);
  if (acao?.startsWith('del_') && confirm(`${b.textContent}? Não dá para desfazer.`)) await admin(acao, { id: +id }, 'Feito', b);
  if (acao === 'tema') {
    const tema = document.documentElement.dataset.tema === 'escuro' ? 'claro' : 'escuro';
    document.documentElement.dataset.tema = tema;
    localStorage.setItem('mega.tema', tema);
    desenhar();
  }
  if (b.dataset.n) {
    const n = +b.dataset.n;
    if (marcados.has(n)) marcados.delete(n);
    else if (marcados.size < 6) marcados.add(n);
    else recado('Já são 6 números. Desmarque um para trocar.');
    atualizarVolante();
  }
  if (acao === 'limpar') { marcados.clear(); atualizarVolante(); }
  if (acao === 'gerar') {
    marcados.clear();
    gerar(modo, D.jogos.filter((j) => familiaDe(j) === D.eu.familia_id).map((j) => j.numeros)).forEach((n) => marcados.add(n));
    atualizarVolante();
    $('#resumo').scrollIntoView({ block: 'nearest' });
  }
  if (acao === 'lancar') {
    const numeros = escolhidos();
    const aviso = avisoDoJogo();
    if (!confirm(`${aviso ? `${aviso}\n\n` : ''}Lançar o jogo ${numeros.map(num).join(' ')} no seu nome?`)) return;
    marcados.clear();
    if (!await fazer('lancar_jogo', { p_numeros: numeros }, 'Jogo lançado', b)) {
      numeros.forEach((n) => marcados.add(n));
      atualizarVolante();
    }
  }
});

addEventListener('hashchange', () => { if (D) { desenhar(); scrollTo(0, 0); } });
// Voltou para o app: busca o que mudou, sem atrapalhar quem está digitando.
addEventListener('visibilitychange', () => {
  if (D && !D.eu.trocar_senha && !document.hidden && !document.activeElement?.matches('input, textarea, select')) carregar().then(() => D && location.hash !== '#admin' && location.hash !== '#comprovantes' && desenhar()).catch(() => {});
});

document.documentElement.dataset.tema = localStorage.getItem('mega.tema') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'escuro' : 'claro');
if (login) entrar(login.nome, login.senha).catch((e) => telaEntrada(e.message));
else telaEntrada();
