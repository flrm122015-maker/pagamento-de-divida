import { useEffect, useState } from "react";
import { openDB } from "idb";
import {
  Wallet, Users, Plus, Search, ArrowLeft, MessageCircle,
  Clock, Trash2, X,
  ChevronRight
} from "lucide-react";
import "./index.css";

type Parcela = {
  numero: number;
  valor: number;
  mesReferencia: string;
  paga: boolean;
  dataPagamento?: string;
};

type Recebimento = {
  id: number;
  valor: number;
  data: string;
  forma?: string;
};

type Cliente = {
  id: number;
  nome: string;
  telefone: string;
  criadoEm: string;
};

type Divida = {
  id: number;
  nome: string;
  telefone: string;
  produto: string;
  valorTotal: number;
  dataCriacao: string;
  clienteId?: number;
  parcelas: Parcela[];
  recebimentos?: Recebimento[];
};

const dbPromise = openDB("pagamento-divida", 2, {
  upgrade(db) {
    if (!db.objectStoreNames.contains("dividas")) {
      db.createObjectStore("dividas", { keyPath: "id" });
    }
    if (!db.objectStoreNames.contains("clientes")) {
      db.createObjectStore("clientes", { keyPath: "id" });
    }
  }
});

const moeda = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

function obterRecebimentos(d: Divida): Recebimento[] {
  if (Array.isArray(d.recebimentos)) return d.recebimentos;

  // Migração automática dos pagamentos antigos registrados por parcela.
  return d.parcelas
    .filter(p => p.paga && p.dataPagamento)
    .map(p => ({
      id: p.numero,
      valor: p.valor,
      data: p.dataPagamento!
    }));
}

function totalRecebido(d: Divida): number {
  return obterRecebimentos(d).reduce((s, r) => s + r.valor, 0);
}

function saldoDivida(d: Divida): number {
  return Math.max(0, Math.round((d.valorTotal - totalRecebido(d)) * 100) / 100);
}

function App() {
  const [dividas, setDividas] = useState<Divida[]>([]);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [clienteSelecionado, setClienteSelecionado] = useState<Cliente | null>(null);
  const [buscaCliente, setBuscaCliente] = useState("");
  const [modalCliente, setModalCliente] = useState(false);
  const [clienteEditando, setClienteEditando] = useState<number | null>(null);
  const [nomeCliente, setNomeCliente] = useState("");
  const [telefoneCliente, setTelefoneCliente] = useState("");
  const [tela, setTela] = useState("inicio");
  const [selecionada, setSelecionada] = useState<Divida | null>(null);
  const [busca, setBusca] = useState("");
  const [modal, setModal] = useState(false);
  const [modalRecebimento, setModalRecebimento] = useState(false);
  const [modalWhatsApp, setModalWhatsApp] = useState(false);
  const [recebimentoEditando, setRecebimentoEditando] = useState<number | null>(null);
  const [valorRecebimento, setValorRecebimento] = useState("");
  const [dataRecebimento, setDataRecebimento] = useState("");
  const [formaRecebimento, setFormaRecebimento] = useState("");
  const [nome, setNome] = useState("");
  const [telefone, setTelefone] = useState("");
  const [produto, setProduto] = useState("");
  const [valor, setValor] = useState("");
  const [quantidade, setQuantidade] = useState("10");
  const hoje = new Date();
  const [dataCriacao, setDataCriacao] = useState(`${hoje.getFullYear()}-${String(hoje.getMonth()+1).padStart(2,"0")}-${String(hoje.getDate()).padStart(2,"0")}`);

  async function carregar() {
    const db = await dbPromise;
    const dados = await db.getAll("dividas");
    let listaClientes: Cliente[] = await db.getAll("clientes");
    const dividasAtualizadas: Divida[] = [];

    for (let i = 0; i < dados.length; i++) {
      const d = dados[i];
      const telefoneLimpo = (d.telefone || "").replace(/\D/g, "");
      let cliente = listaClientes.find(
        c => c.telefone.replace(/\D/g, "") === telefoneLimpo
      );

      if (!cliente && telefoneLimpo) {
        cliente = {
          id: Date.now() + i,
          nome: d.nome,
          telefone: telefoneLimpo,
          criadoEm: d.dataCriacao || new Date().toISOString().slice(0, 10)
        };
        await db.put("clientes", cliente);
        listaClientes.push(cliente);
      }

      if (cliente && d.clienteId !== cliente.id) {
        const atualizada = { ...d, clienteId: cliente.id };
        await db.put("dividas", atualizada);
        dividasAtualizadas.push(atualizada);
      } else {
        dividasAtualizadas.push(d);
      }
    }

    setClientes(listaClientes.sort((a, b) => a.nome.localeCompare(b.nome)));
    setDividas(dividasAtualizadas);

    if (selecionada) {
      setSelecionada(
        dividasAtualizadas.find(d => d.id === selecionada.id) || null
      );
    }

    if (clienteSelecionado) {
      setClienteSelecionado(
        listaClientes.find(c => c.id === clienteSelecionado.id) || null
      );
    }
  }

  useEffect(() => {
    carregar();
  }, []);

  const totalReceber = dividas.reduce((s, d) => s + saldoDivida(d), 0);

  const totalClientes = clientes.length;

  const pendentes = dividas.filter(d => saldoDivida(d) > 0).length;

  function abrirNovoCliente() {
    setClienteEditando(null);
    setNomeCliente("");
    setTelefoneCliente("");
    setModalCliente(true);
  }

  function abrirEdicaoCliente(c: Cliente) {
    setClienteEditando(c.id);
    setNomeCliente(c.nome);
    setTelefoneCliente(c.telefone);
    setModalCliente(true);
  }

  async function salvarCliente(e: React.FormEvent) {
    e.preventDefault();

    try {
      const nomeLimpo = nomeCliente.trim();
      const telefoneLimpo = telefoneCliente.replace(/\D/g, "");

      if (!nomeLimpo || telefoneLimpo.length < 10 || telefoneLimpo.length > 13) {
        alert("Informe o nome e um WhatsApp válido com DDD.");
        return;
      }

      const db = await dbPromise;

      if (!db.objectStoreNames.contains("clientes")) {
        throw new Error("A tabela de clientes não existe no banco de dados.");
      }

      const existentes: Cliente[] = await db.getAll("clientes");

      const duplicado = existentes.find(c =>
        c.telefone.replace(/\D/g, "") === telefoneLimpo &&
        c.id !== clienteEditando
      );

      if (duplicado) {
        alert("Já existe um cliente cadastrado com esse WhatsApp.");
        return;
      }

      const atual = existentes.find(c => c.id === clienteEditando);

      const cliente: Cliente = {
        id: clienteEditando ?? Date.now(),
        nome: nomeLimpo,
        telefone: telefoneLimpo,
        criadoEm: atual?.criadoEm || new Date().toISOString().slice(0, 10)
      };

      await db.put("clientes", cliente);

      if (atual) {
        const dividasDoCliente: Divida[] = await db.getAll("dividas");

        for (const d of dividasDoCliente) {
          if (d.clienteId === cliente.id) {
            await db.put("dividas", {
              ...d,
              nome: cliente.nome,
              telefone: cliente.telefone
            });
          }
        }
      }

      await carregar();

      setModalCliente(false);
      setClienteEditando(null);
      setNomeCliente("");
      setTelefoneCliente("");

      alert("Cliente cadastrado com sucesso!");

    } catch (erro) {
      console.error("Erro ao salvar cliente:", erro);

      const mensagem = erro instanceof Error
        ? erro.message
        : String(erro);

      alert("Não foi possível salvar o cliente.\n\nDetalhes: " + mensagem);
    }
  }

  async function excluirCliente(id: number) {
    const cliente = clientes.find(c => c.id === id);
    if (!cliente) return;

    const possuiDividas = dividas.some(d => d.clienteId === id);

    if (possuiDividas) {
      alert("Este cliente possui dívidas vinculadas. Não é possível excluí-lo para preservar o histórico financeiro.");
      return;
    }

    if (!confirm(`Deseja excluir o cadastro de ${cliente.nome}?`)) return;

    const db = await dbPromise;
    await db.delete("clientes", id);

    if (clienteSelecionado?.id === id) {
      setClienteSelecionado(null);
      setTela("clientes");
    }

    await carregar();
  }

  function abrirDetalheCliente(c: Cliente) {
    setClienteSelecionado(c);
    setTela("cliente-detalhe");
  }
  async function salvarDivida(e: React.FormEvent) {
    e.preventDefault();
    const total = Number(valor.replace(",", "."));
    const qtd = Number(quantidade);

    if (!nome.trim() || !produto.trim() || !telefone.trim() ||
        !total || total <= 0 || !qtd || qtd < 1 || qtd > 120 ||
        !dataCriacao) {
      alert("Confira os dados preenchidos.");
      return;
    }

    const [ano, mes] = dataCriacao.split("-").map(Number);
    const parcelas: Parcela[] = Array.from({ length: qtd }, (_, i) => {
      const data = new Date(ano, mes - 1 + i, 1);
      const mesReferencia = `${data.getFullYear()}-${String(data.getMonth()+1).padStart(2,"0")}`;
      return {
        numero: i + 1,
        valor: Math.round((total / qtd) * 100) / 100,
        mesReferencia,
        paga: false
      };
    });

    const diferenca = Math.round((total - parcelas.reduce((s, p) => s + p.valor, 0)) * 100) / 100;
    parcelas[parcelas.length - 1].valor =
      Math.round((parcelas[parcelas.length - 1].valor + diferenca) * 100) / 100;

    const db = await dbPromise;
    const telefoneLimpo = telefone.replace(/\D/g, "");
    const clientesAtuais: Cliente[] = await db.getAll("clientes");

    let cliente = clientesAtuais.find(
      c => c.telefone.replace(/\D/g, "") === telefoneLimpo
    );

    if (!cliente) {
      cliente = {
        id: Date.now(),
        nome: nome.trim(),
        telefone: telefoneLimpo,
        criadoEm: dataCriacao
      };
      await db.put("clientes", cliente);
    }

    const nova: Divida = {
      id: Date.now() + 1,
      clienteId: cliente.id,
      nome: cliente.nome,
      telefone: cliente.telefone,
      produto: produto.trim(),
      valorTotal: total,
      dataCriacao,
      parcelas,
      recebimentos: []
    };

    await db.put("dividas", nova);
    await carregar();
    setModal(false);
    setNome("");
    setTelefone("");
    setProduto("");
    setValor("");
    setQuantidade("10");
    setDataCriacao(`${hoje.getFullYear()}-${String(hoje.getMonth()+1).padStart(2,"0")}-${String(hoje.getDate()).padStart(2,"0")}`);
  }

  function abrirModalRecebimento() {
    if (!selecionada || saldoDivida(selecionada) <= 0) return;

    const hoje = new Date();
    const dataHoje = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}-${String(hoje.getDate()).padStart(2, "0")}`;

    setRecebimentoEditando(null);
    setValorRecebimento("");
    setDataRecebimento(dataHoje);
    setFormaRecebimento("");
    setModalRecebimento(true);
  }

  function iniciarEdicaoRecebimento(r: Recebimento) {
    setRecebimentoEditando(r.id);
    setValorRecebimento(String(r.valor.toFixed(2)));
    setDataRecebimento(r.data);
    setFormaRecebimento(r.forma || "");
    setModalRecebimento(true);
  }

  async function confirmarRecebimento() {
    if (!selecionada) return;

    const valorNumerico = Number(valorRecebimento.replace(",", "."));
    const dataTeste = new Date(`${dataRecebimento}T12:00:00`);

    if (!valorNumerico || valorNumerico <= 0) {
      alert("Informe um valor válido.");
      return;
    }

    if (!dataRecebimento || isNaN(dataTeste.getTime()) ||
        dataTeste.toISOString().slice(0, 10) !== dataRecebimento) {
      alert("Selecione uma data válida.");
      return;
    }

    const valorCentavos = Math.round(valorNumerico * 100) / 100;
    const recebimentosAtuais = obterRecebimentos(selecionada);
    const recebimentoAnterior = recebimentosAtuais.find(
      r => r.id === recebimentoEditando
    );

    const saldoDisponivel = saldoDivida(selecionada) +
      (recebimentoAnterior?.valor || 0);

    if (valorCentavos > saldoDisponivel) {
      alert(`O valor informado é maior que o saldo disponível de ${moeda(saldoDisponivel)}.`);
      return;
    }

    const novoRecebimento: Recebimento = {
      id: recebimentoEditando ?? Date.now(),
      valor: valorCentavos,
      data: dataRecebimento,
      forma: formaRecebimento.trim()
    };

    const novosRecebimentos = recebimentoEditando !== null
      ? recebimentosAtuais.map(r =>
          r.id === recebimentoEditando ? novoRecebimento : r
        )
      : [...recebimentosAtuais, novoRecebimento];

    const atualizada: Divida = {
      ...selecionada,
      recebimentos: novosRecebimentos
    };

    const db = await dbPromise;
    await db.put("dividas", atualizada);

    setSelecionada(atualizada);
    setModalRecebimento(false);
    setRecebimentoEditando(null);
    setValorRecebimento("");
    setFormaRecebimento("");
    await carregar();
    setSelecionada(atualizada);
  }

  async function excluirRecebimento(id: number) {
    if (!selecionada) return;

    const recebimento = obterRecebimentos(selecionada).find(r => r.id === id);
    if (!recebimento) return;

    if (!confirm(
      `Deseja excluir o recebimento de ${moeda(recebimento.valor)} registrado em ${recebimento.data.split("-").reverse().join("/")}? O saldo devedor será recalculado.`
    )) return;

    const atualizada: Divida = {
      ...selecionada,
      recebimentos: obterRecebimentos(selecionada).filter(r => r.id !== id)
    };

    const db = await dbPromise;
    await db.put("dividas", atualizada);

    setSelecionada(atualizada);
    await carregar();
    setSelecionada(atualizada);
  }
  async function excluirDivida() {
    if (!selecionada || !confirm("Deseja excluir esta dívida e todo seu histórico?")) return;
    const db = await dbPromise;
    await db.delete("dividas", selecionada.id);
    setSelecionada(null);
    setTela("inicio");
    await carregar();
  }

  function enviarWhatsApp(tipo: "normal" | "business") {
    if (!selecionada) return;

    const recebimentos = obterRecebimentos(selecionada)
      .slice()
      .sort((a, b) => a.data.localeCompare(b.data));

    const totalPago = totalRecebido(selecionada);
    const saldo = saldoDivida(selecionada);

    const historico = recebimentos.length > 0
      ? recebimentos.map(r =>
          `• ${r.data.split("-").reverse().join("/")} — ${moeda(r.valor)} — ${r.forma?.trim() || "Forma não informada"}`
        ).join("\n")
      : "Nenhum recebimento registrado até o momento.";

    const mensagem =
      `Olá, ${selecionada.nome}!\n\n` +
      `Segue a atualização da sua dívida:\n` +
      `Produto: ${selecionada.produto}\n\n` +
      `VALOR ORIGINAL DA DÍVIDA: ${moeda(selecionada.valorTotal)}\n\n` +
      `HISTÓRICO DE RECEBIMENTOS:\n${historico}\n\n` +
      `TOTAL RECEBIDO: ${moeda(totalPago)}\n` +
      `SALDO DEVEDOR: ${moeda(saldo)}\n\n` +
      `Todos os valores recebidos foram descontados do valor original da dívida.\n\n` +
      `Obrigado pela preferência!`;

    const numero = selecionada.telefone.startsWith("55")
      ? selecionada.telefone
      : "55" + selecionada.telefone;

    const texto = encodeURIComponent(mensagem);
    const fallback = `https://wa.me/${numero}?text=${texto}`;

    setModalWhatsApp(false);

    if (/Android/i.test(navigator.userAgent)) {
      const pacote = tipo === "business"
        ? "com.whatsapp.w4b"
        : "com.whatsapp";

      const intent =
        `intent://send?phone=${numero}&text=${texto}` +
        `#Intent;scheme=whatsapp;package=${pacote};` +
        `S.browser_fallback_url=${encodeURIComponent(fallback)};end`;

      window.location.href = intent;
    } else {
      window.open(fallback, "_blank");
    }
  }

  function abrirDetalhe(d: Divida) {
    setSelecionada(d);
    setTela("detalhe");
  }

  const filtradas = dividas.filter(d =>
    d.nome.toLowerCase().includes(busca.toLowerCase()) ||
    d.produto.toLowerCase().includes(busca.toLowerCase())
  );

  const totalPago = (d: Divida) => totalRecebido(d);

  const dataHoje = new Date().toLocaleDateString("pt-BR", {
    day: "2-digit", month: "long", year: "numeric"
  });

  return (
    <main className="app">
      <header className="topbar">
        {tela === "detalhe" || tela === "cliente-detalhe" ? (
          <button className="icon-btn" onClick={() => setTela(tela === "cliente-detalhe" ? "clientes" : "inicio")}><ArrowLeft /></button>
        ) : (
          <div className="brand-icon"><Wallet size={22}/></div>
        )}
        <div className="brand-text">
          <strong>Meu Controle</strong>
          <span>Pagamento de dívidas</span>
        </div>
        <div className="top-spacer"/>
        <span className="online-dot"/>
      </header>

      {tela === "inicio" && (
        <section className="content">
          <div className="greeting">
            <span>VISÃO GERAL</span>
            <h1>Olá! 👋</h1>
            <p>{dataHoje}</p>
          </div>

          <div className="balance-card">
            <span>Saldo a receber</span>
            <h2>{moeda(totalReceber)}</h2>
            <div className="balance-footer">
              <span><Users size={15}/> {totalClientes} clientes</span>
              <span><Clock size={15}/> {pendentes} dívidas em aberto</span>
            </div>
          </div>

          <div className="section-heading">
            <div><h3>Suas dívidas</h3><p>Acompanhe os pagamentos</p></div>
            <button className="add-btn" onClick={() => setModal(true)}><Plus size={19}/> Nova</button>
          </div>

          <div className="search-box">
            <Search size={19}/>
            <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar cliente ou produto..."/>
          </div>

          {filtradas.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon"><Wallet size={32}/></div>
              <h3>Nenhuma dívida cadastrada</h3>
              <p>Cadastre uma pessoa e comece a acompanhar os pagamentos.</p>
              <button className="primary-btn" onClick={() => setModal(true)}><Plus size={18}/> Cadastrar dívida</button>
            </div>
          ) : (
            <div className="debt-list">
              {filtradas.map(d => {
                const saldo = d.valorTotal - totalPago(d);
                const progresso = totalPago(d) / d.valorTotal * 100;
                return (
                  <button className="debt-card" key={d.id} onClick={() => abrirDetalhe(d)}>
                    <div className="avatar">{d.nome.charAt(0).toUpperCase()}</div>
                    <div className="debt-info">
                      <strong>{d.nome}</strong>
                      <span>{d.produto}</span>
                      <div className="progress-track"><div style={{width: `${progresso}%`}}/></div>
                      <small>{d.parcelas.filter(p => p.paga).length} de {d.parcelas.length} parcelas pagas</small>
                    </div>
                    <div className="debt-value">
                      <strong>{moeda(saldo)}</strong>
                      <span>restante</span>
                      <ChevronRight size={18}/>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {tela === "clientes" && (
        <section className="content">
          <div className="greeting">
            <span>CADASTROS</span>
            <h1>Clientes</h1>
            <p>Gerencie sua carteira de clientes</p>
          </div>

          <div className="client-summary">
            <div>
              <strong>{clientes.length}</strong>
              <span>Clientes cadastrados</span>
            </div>
            <div>
              <strong>{clientes.filter(c => dividas.some(d => d.clienteId === c.id && saldoDivida(d) > 0)).length}</strong>
              <span>Com saldo em aberto</span>
            </div>
          </div>

          <div className="section-heading">
            <div>
              <h3>Lista de clientes</h3>
              <p>Cadastre mesmo sem uma dívida</p>
            </div>
            <button className="add-btn" onClick={abrirNovoCliente}>
              <Plus size={18}/> Novo
            </button>
          </div>

          <div className="search-box">
            <Search size={19}/>
            <input
              value={buscaCliente}
              onChange={e => setBuscaCliente(e.target.value)}
              placeholder="Buscar por nome ou WhatsApp..."
            />
          </div>

          <div className="client-list">
            {clientes.filter(c =>
              c.nome.toLowerCase().includes(buscaCliente.toLowerCase()) ||
              c.telefone.includes(buscaCliente.replace(/\D/g, ""))
            ).length === 0 ? (
              <div className="empty-state">
                <div className="empty-icon"><Users size={32}/></div>
                <h3>Nenhum cliente encontrado</h3>
                <p>Cadastre um cliente para começar sua carteira.</p>
                <button className="primary-btn" onClick={abrirNovoCliente}>
                  <Plus size={18}/> Cadastrar cliente
                </button>
              </div>
            ) : (
              clientes
                .filter(c =>
                  c.nome.toLowerCase().includes(buscaCliente.toLowerCase()) ||
                  c.telefone.includes(buscaCliente.replace(/\D/g, ""))
                )
                .map(c => {
                  const dividasCliente = dividas.filter(d => d.clienteId === c.id);
                  const saldo = dividasCliente.reduce((s, d) => s + saldoDivida(d), 0);

                  return (
                    <div className="client-card" key={c.id}>
                      <button className="client-open" onClick={() => abrirDetalheCliente(c)}>
                        <div className="avatar">{c.nome.charAt(0).toUpperCase()}</div>
                        <div className="client-info">
                          <strong>{c.nome}</strong>
                          <span>{c.telefone}</span>
                          <small>{dividasCliente.length} dívida(s) cadastrada(s)</small>
                        </div>
                        <div className="client-balance">
                          <strong>{moeda(saldo)}</strong>
                          <span>em aberto</span>
                          <ChevronRight size={17}/>
                        </div>
                      </button>
                      <div className="client-card-actions">
                        <button onClick={() => abrirEdicaoCliente(c)}>Editar cadastro</button>
                        <button onClick={() => excluirCliente(c.id)}>Excluir</button>
                      </div>
                    </div>
                  );
                })
            )}
          </div>
        </section>
      )}

      {tela === "cliente-detalhe" && clienteSelecionado && (
        <section className="content">
          <div className="detail-heading">
            <div className="avatar large">{clienteSelecionado.nome.charAt(0).toUpperCase()}</div>
            <h1>{clienteSelecionado.nome}</h1>
            <p>WhatsApp: {clienteSelecionado.telefone}</p>
          </div>

          <div className="detail-balance">
            <span>Saldo total em aberto</span>
            <h2>
              {moeda(dividas.filter(d => d.clienteId === clienteSelecionado.id)
                .reduce((s, d) => s + saldoDivida(d), 0))}
            </h2>
            <div className="detail-stats">
              <div>
                <span>Total de dívidas</span>
                <strong>{dividas.filter(d => d.clienteId === clienteSelecionado.id).length}</strong>
              </div>
              <div>
                <span>Total recebido</span>
                <strong className="green">
                  {moeda(dividas.filter(d => d.clienteId === clienteSelecionado.id)
                    .reduce((s, d) => s + totalRecebido(d), 0))}
                </strong>
              </div>
            </div>
          </div>

          <div className="section-heading">
            <div>
              <h3>Dívidas deste cliente</h3>
              <p>Histórico de compras e pagamentos</p>
            </div>
            <button className="add-btn" onClick={() => {
              setNome(clienteSelecionado.nome);
              setTelefone(clienteSelecionado.telefone);
              setProduto("");
              setValor("");
              setQuantidade("10");
              setModal(true);
            }}>
              <Plus size={18}/> Nova dívida
            </button>
          </div>

          {dividas.filter(d => d.clienteId === clienteSelecionado.id).length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon"><Wallet size={32}/></div>
              <h3>Nenhuma dívida registrada</h3>
              <p>Este cliente está cadastrado, mas ainda não possui dívidas.</p>
            </div>
          ) : (
            <div className="debt-list">
              {dividas.filter(d => d.clienteId === clienteSelecionado.id).map(d => (
                <button className="debt-card" key={d.id} onClick={() => abrirDetalhe(d)}>
                  <div className="avatar"><Wallet size={19}/></div>
                  <div className="debt-info">
                    <strong>{d.produto}</strong>
                    <span>Valor original: {moeda(d.valorTotal)}</span>
                    <small>Criada em {d.dataCriacao.split("-").reverse().join("/")}</small>
                  </div>
                  <div className="debt-value">
                    <strong>{moeda(saldoDivida(d))}</strong>
                    <span>restante</span>
                    <ChevronRight size={18}/>
                  </div>
                </button>
              ))}
            </div>
          )}

          <button className="secondary-client-btn" onClick={() => abrirEdicaoCliente(clienteSelecionado)}>
            Editar dados do cliente
          </button>
        </section>
      )}
      {tela === "detalhe" && selecionada && (
        <section className="content">
          <div className="detail-heading">
            <div className="avatar large">{selecionada.nome.charAt(0).toUpperCase()}</div>
            <h1>{selecionada.nome}</h1>
            <p>{selecionada.produto} · Criada em {selecionada.dataCriacao?.split("-").reverse().join("/")}</p>
          </div>

          <div className="detail-balance">
            <span>Saldo devedor</span>
            <h2>{moeda(selecionada.valorTotal - totalPago(selecionada))}</h2>
            <div className="detail-stats">
              <div><span>Valor total</span><strong>{moeda(selecionada.valorTotal)}</strong></div>
              <div><span>Já pago</span><strong className="green">{moeda(totalPago(selecionada))}</strong></div>
            </div>
            <div className="progress-track big"><div style={{width: `${totalPago(selecionada) / selecionada.valorTotal * 100}%`}}/></div>
          </div>

          <div className="section-heading">
            <div>
              <h3>Histórico de recebimentos</h3>
              <p>Valores recebidos e abatidos da dívida</p>
            </div>
          </div>

          <button className="primary-btn full receipt-add-btn" onClick={abrirModalRecebimento}>
            <Plus size={18}/> Registrar recebimento
          </button>

          <div className="receipt-list">
            {obterRecebimentos(selecionada).length === 0 ? (
              <div className="empty-state">
                <p>Nenhum recebimento registrado ainda.</p>
              </div>
            ) : (
              obterRecebimentos(selecionada)
                .slice()
                .sort((a, b) => b.data.localeCompare(a.data))
                .map(r => (
                  <div className="receipt-item" key={r.id}>
                    <div className="receipt-main">
                      <strong>{r.data.split("-").reverse().join("/")}</strong>
                      <span>{r.forma?.trim() || "Forma não informada"}</span>
                      <strong className="green">{moeda(r.valor)}</strong>
                    </div>
                    <div className="receipt-actions">
                      <button
                        type="button"
                        className="receipt-edit-btn"
                        onClick={() => iniciarEdicaoRecebimento(r)}
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        className="receipt-delete-btn"
                        onClick={() => excluirRecebimento(r.id)}
                      >
                        Excluir
                      </button>
                    </div>
                  </div>
                ))
            )}
          </div>

          <button className="whatsapp-btn" onClick={() => setModalWhatsApp(true)}>
            <MessageCircle size={20}/> Enviar atualização pelo WhatsApp
          </button>
          <button className="delete-btn" onClick={excluirDivida}><Trash2 size={16}/> Excluir dívida</button>
        </section>
      )}

      <nav className="bottom-nav">
        <button className={tela === "inicio" || tela === "detalhe" ? "active" : ""} onClick={() => setTela("inicio")}>
          <Wallet size={21}/><span>Início</span>
        </button>
        <button className={tela === "clientes" || tela === "cliente-detalhe" ? "active" : ""} onClick={() => { setBuscaCliente(""); setTela("clientes"); }}>
          <Users size={21}/><span>Clientes</span>
        </button>
        <button onClick={() => setModal(true)}>
          <Plus size={23}/><span>Nova dívida</span>
        </button>
      </nav>

      {modalWhatsApp && (
        <div className="modal-overlay" onClick={() => setModalWhatsApp(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <span>ESCOLHER APLICATIVO</span>
                <h2>Como deseja enviar?</h2>
              </div>
              <button className="icon-btn" onClick={() => setModalWhatsApp(false)}>
                <X />
              </button>
            </div>

            <p className="payment-hint">
              Selecione qual versão do WhatsApp deseja utilizar para enviar a atualização ao cliente.
            </p>

            <button
              className="primary-btn full"
              onClick={() => enviarWhatsApp("normal")}
            >
              <MessageCircle size={19} /> WhatsApp normal
            </button>

            <button
              className="whatsapp-btn"
              onClick={() => enviarWhatsApp("business")}
            >
              <MessageCircle size={19} /> WhatsApp Business
            </button>
          </div>
        </div>
      )}

      {modalCliente && (
        <div className="modal-overlay" onClick={() => setModalCliente(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <span>{clienteEditando !== null ? "EDITAR CLIENTE" : "NOVO CLIENTE"}</span>
                <h2>{clienteEditando !== null ? "Atualizar cadastro" : "Cadastrar cliente"}</h2>
              </div>
              <button className="icon-btn" onClick={() => setModalCliente(false)}><X/></button>
            </div>
            <form onSubmit={salvarCliente}>
              <label>
                Nome completo
                <input required value={nomeCliente} onChange={e => setNomeCliente(e.target.value)} placeholder="Nome do cliente"/>
              </label>
              <label>
                WhatsApp com DDD
                <input required type="tel" value={telefoneCliente} onChange={e => setTelefoneCliente(e.target.value)} placeholder="Ex.: 91999999999"/>
              </label>
              <button className="primary-btn full" type="submit">
                {clienteEditando !== null ? "Salvar alterações" : "Cadastrar cliente"}
              </button>
            </form>
          </div>
        </div>
      )}
      {modalRecebimento && selecionada && (
        <div className="modal-overlay" onClick={() => { setModalRecebimento(false); setRecebimentoEditando(null); }}>
          <div className="modal payment-modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <span>{recebimentoEditando !== null ? "EDITAR RECEBIMENTO" : "NOVO RECEBIMENTO"}</span>
                <h2>{recebimentoEditando !== null ? "Editar valor" : "Registrar valor"}</h2>
              </div>
              <button className="icon-btn" onClick={() => { setModalRecebimento(false); setRecebimentoEditando(null); }}>
                <X />
              </button>
            </div>

            <div className="preview-value">
              <span>Saldo devedor atual</span>
              <strong>{moeda(saldoDivida(selecionada))}</strong>
            </div>

            <label>
              Valor recebido (R$)
              <input
                type="number"
                min="0.01"
                max={saldoDivida(selecionada)}
                step="0.01"
                required
                value={valorRecebimento}
                onChange={e => setValorRecebimento(e.target.value)}
                placeholder="Ex.: 50,00"
              />
            </label>

            <label>
              Data em que recebeu
              <input
                type="date"
                required
                value={dataRecebimento}
                onChange={e => setDataRecebimento(e.target.value)}
              />
            </label>

            <label>
              Forma de recebimento (opcional)
              <input
                type="text"
                value={formaRecebimento}
                onChange={e => setFormaRecebimento(e.target.value)}
                placeholder="Ex.: Pix, dinheiro, cartão..."
                maxLength={80}
              />
            </label>

            <p className="payment-hint">
              Você pode registrar qualquer valor, mesmo que seja menor que uma parcela prevista.
              O valor será descontado diretamente do saldo devedor.
            </p>

            <button className="primary-btn full" onClick={confirmarRecebimento}>
              {recebimentoEditando !== null ? "Salvar alterações" : "Confirmar recebimento"}
            </button>
          </div>
        </div>
      )}
      {modal && (
        <div className="modal-overlay" onClick={() => setModal(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div><span>NOVO CADASTRO</span><h2>Nova dívida</h2></div>
              <button className="icon-btn" onClick={() => setModal(false)}><X/></button>
            </div>
            <form onSubmit={salvarDivida}>
              <label>Nome do cliente<input required value={nome} onChange={e => setNome(e.target.value)} placeholder="Nome completo"/></label>
              <label>WhatsApp<input required type="tel" value={telefone} onChange={e => setTelefone(e.target.value)} placeholder="DDD + número"/></label>
              <label>Produto<input required value={produto} onChange={e => setProduto(e.target.value)} placeholder="Produto comprado"/></label>
              <div className="form-row">
                <label>Valor total (R$)<input required type="number" min="0.01" step="0.01" value={valor} onChange={e => setValor(e.target.value)} placeholder="0,00"/></label>
                <label>Parcelas<input required type="number" min="1" max="120" value={quantidade} onChange={e => setQuantidade(e.target.value)}/></label>
              </div>
              <label>Data de criação da dívida<input required type="date" value={dataCriacao} onChange={e => setDataCriacao(e.target.value)}/></label>
              {Number(valor) > 0 && Number(quantidade) > 0 && (
                <div className="preview-value"><span>Valor aproximado da parcela</span><strong>{moeda(Number(valor) / Number(quantidade))}</strong></div>
              )}
              <button className="primary-btn full" type="submit">Salvar dívida</button>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}

export default App;












