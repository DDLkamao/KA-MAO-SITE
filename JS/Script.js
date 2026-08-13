

/*
 * LÓGICA SITE KA-MÃO — VERSÃO ESTÁTICA (GitHub Pages)
 * Produtos: lidos de ./produtos.json (sem backend)
 * Pedido: enviado via POST para o webhook do n8n, depois redireciona pro WhatsApp
 */

document.addEventListener('DOMContentLoaded', () => {

    // ======= CONFIGURAÇÃO DO PEDIDO (WHATSAPP + N8N) =======
    const NUMERO_WHATSAPP = "5521979086060";
    // ATENÇÃO: troque para a URL de PRODUÇÃO (/webhook/...) depois de ativar o workflow no n8n
    const URL_WEBHOOK_N8N = "https://kamao.app.n8n.cloud/webhook/SEU-ID-AQUI";

    // Armazenamento global dos produtos vindos do produtos.json
    let dadosProdutos = [];

    // Subcategorias por seção
    const subcategoriasMap = {
        quadros: ['Mosaico', 'Tigre', 'Águia', 'Taco', 'Origami'],
        banquetas: ['Alta', 'Baixa'],
        'quem-somos': [],
        outros: []
    };

    // Estado do Carrinho em memória
    let carrinho = [];
    let produtoSelecionadoModal = null;

    // Estado do card único de navegação
    let produtosAtuais = [];
    let indexProdutoAtual = 0;

    // Elementos DOM
    const menuBotoes = document.querySelectorAll('.btn-quadro');
    const subfiltrosBar = document.getElementById('subfiltros-bar');
    const produtosGrid = document.getElementById('produtos-grid');

    // Elementos Modal Produto
    const modal = document.getElementById('modal-produto');
    const modalFechar = document.getElementById('modal-fechar');
    const modalImgPrincipal = document.getElementById('modal-img-principal');
    const modalMiniaturas = document.getElementById('modal-miniaturas');
    const modalNome = document.getElementById('modal-nome');
    const modalMaterial = document.getElementById('modal-material');
    const modalMedidas = document.getElementById('modal-medidas');
    const modalDescricao = document.getElementById('modal-descricao');
    const modalPreco = document.getElementById('modal-preco');
    const inputQtd = document.getElementById('input-qtd');
    const btnQtdMenos = document.getElementById('btn-qtd-menos');
    const btnQtdMais = document.getElementById('btn-qtd-mais');
    const btnAdicionarCarrinho = document.getElementById('btn-adicionar-carrinho');

    // Elementos Resumo Carrinho Topo
    const resumoProdutosQtd = document.getElementById('resumo-produtos-qtd');
    const resumoQtdTotal = document.getElementById('resumo-qtd-total');
    const resumoValorTotal = document.getElementById('resumo-valor-total');

    // Elementos Barra Finalizar / Modal Checkout
    const barraFinalizar = document.getElementById('barra-finalizar');
    const barraTotal = document.getElementById('barra-total');
    const btnFinalizarPedido = document.getElementById('btn-finalizar-pedido');
    const modalCheckout = document.getElementById('modal-checkout');
    const checkoutFechar = document.getElementById('checkout-fechar');
    const checkoutResumoItens = document.getElementById('checkout-resumo-itens');
    const checkoutNome = document.getElementById('checkout-nome');
    const checkoutEndereco = document.getElementById('checkout-endereco');
    const checkoutEnviar = document.getElementById('checkout-enviar');

    // 0. CARREGAR PRODUTOS DO ARQUIVO ESTÁTICO produtos.json
    async function carregarProdutosDoJSON() {
        produtosGrid.innerHTML = '<p style="grid-column: 1/-1; text-align: center; color: var(--texto-suave); padding: 40px 0;">Carregando peças da KA-MÃO...</p>';

        try {
            const resposta = await fetch('produtos.json');
            if (!resposta.ok) throw new Error("Erro ao carregar produtos.json");

            const produtosArquivo = await resposta.json();

            dadosProdutos = produtosArquivo.map(p => {
                const arrayImagens = p.imagem
                    ? [p.imagem]
                    : ['img/fundo-pinus.jpg'];

                return {
                    id: p.id,
                    categoria: p.categoria_nome ? p.categoria_nome.toLowerCase() : 'quadros',
                    subcategoria: p.subcategoria_nome || '',
                    nome: p.nome,
                    preco: p.preco_loja || 0,
                    largura: p.largura || 0,
                    altura: p.altura || 0,
                    material: p.material || 'Madeira Maciça',
                    descricao: p.observacao || 'Peça autoral desenvolvida com acabamento artesanal.',
                    imagens: arrayImagens
                };
            });

            carregarSecao('quadros');

        } catch (erro) {
            console.error("Erro ao carregar produtos.json:", erro);
            produtosGrid.innerHTML = `
                <div style="grid-column: 1/-1; text-align: center; padding: 40px 0;">
                    <p style="color: #e74c3c; font-weight: bold;">Não foi possível carregar o catálogo no momento.</p>
                    <p style="color: var(--texto-suave); font-size: 0.9rem;">Verifique se o arquivo produtos.json está no mesmo repositório.</p>
                </div>
            `;
        }
    }

    // 1. GERENCIAMENTO DE NAVEGAÇÃO / MENU
    menuBotoes.forEach(btn => {
        btn.addEventListener('click', () => {
            menuBotoes.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');

            const categoria = btn.getAttribute('data-categoria');
            carregarSecao(categoria);
        });
    });

    function carregarSecao(categoria) {
        subfiltrosBar.innerHTML = '';

        if (categoria === 'quem-somos') {
            renderizarQuemSomos();
            return;
        }

        const subs = subcategoriasMap[categoria] || [];
        if (subs.length > 0) {
            subs.forEach((sub, index) => {
                const btnSub = document.createElement('button');
                btnSub.className = `btn-subfiltro ${index === 0 ? 'active' : ''}`;
                btnSub.textContent = sub;
                btnSub.addEventListener('click', () => {
                    document.querySelectorAll('.btn-subfiltro').forEach(s => s.classList.remove('active'));
                    btnSub.classList.add('active');
                    filtrarEExibirProdutos(categoria, sub);
                });
                subfiltrosBar.appendChild(btnSub);
            });
            filtrarEExibirProdutos(categoria, subs[0]);
        } else {
            filtrarEExibirProdutos(categoria, null);
        }
    }

    // 2. FILTRAGEM
    function filtrarEExibirProdutos(categoria, subcategoria) {
        let filtrados = dadosProdutos.filter(p => p.categoria === categoria);
        if (subcategoria) {
            filtrados = filtrados.filter(p => p.subcategoria.toLowerCase() === subcategoria.toLowerCase());
        }

        produtosAtuais = filtrados;
        indexProdutoAtual = 0;

        if (produtosAtuais.length === 0) {
            produtosGrid.innerHTML = '<p style="grid-column: 1/-1; text-align: center; color: var(--texto-suave); padding: 40px 0;">Nenhuma peça disponível nesta categoria no momento.</p>';
            return;
        }

        renderizarCardProdutoAtual();
    }

    // 3. RENDERIZAÇÃO DO CARD ATUAL
    function renderizarCardProdutoAtual() {
        produtosGrid.innerHTML = '';

        const produto = produtosAtuais[indexProdutoAtual];
        const listaImagens = Array.isArray(produto.imagens) && produto.imagens.length > 0
            ? produto.imagens
            : ['img/fundo-pinus.jpg'];

        const card = document.createElement('div');
        card.className = 'card-produto';
        card.innerHTML = `
            <div class="card-imagem-wrapper">
                <img class="img-card-exibida" src="${listaImagens[0]}" alt="${produto.nome}" onerror="this.src='https://via.placeholder.com/300/eadecc/1a1a1a?text=KA-M%C3%83O'">
            </div>
            <div class="card-info">
                <h3>${produto.nome}</h3>
                <span class="preco">R$ ${produto.preco.toFixed(2).replace('.', ',')}</span>

                <div class="card-galeria-controles" style="display: flex; gap: 8px; align-items: center; justify-content: space-between; margin-top: 10px;">
                    <button type="button" class="btn-card-prev" title="Produto anterior" style="padding: 6px 12px; cursor: pointer;">🔺</button>
                    <button type="button" class="btn-card-add" style="flex: 1; font-weight: bold; padding: 6px; cursor: pointer;">Adicionar</button>
                    <button type="button" class="btn-card-next" title="Próximo produto" style="padding: 6px 12px; cursor: pointer;">🔻</button>
                </div>
            </div>
        `;

        const btnPrev = card.querySelector('.btn-card-prev');
        const btnNext = card.querySelector('.btn-card-next');
        const btnAddCard = card.querySelector('.btn-card-add');

        btnPrev.addEventListener('click', (e) => {
            e.stopPropagation();
            indexProdutoAtual = (indexProdutoAtual - 1 + produtosAtuais.length) % produtosAtuais.length;
            renderizarCardProdutoAtual();
        });

        btnNext.addEventListener('click', (e) => {
            e.stopPropagation();
            indexProdutoAtual = (indexProdutoAtual + 1) % produtosAtuais.length;
            renderizarCardProdutoAtual();
        });

        btnAddCard.addEventListener('click', (e) => {
            e.stopPropagation();
            adicionarDiretoCarrinho(produto, 1);
        });

        card.querySelector('.card-imagem-wrapper').addEventListener('click', () => {
            abrirModal(produto, listaImagens[0]);
        });

        produtosGrid.appendChild(card);
    }

    function renderizarQuemSomos() {
        produtosGrid.innerHTML = `
            <div class="quem-somos-box" style="grid-column: 1/-1;">
                <h2>FILOSOFIA KA-MÃO</h2>
                <p>A KA-MÃO existe para transformar sobras de madeira e materiais descartados em peças de alto valor de design e utilidade.</p>
                <p>Nossa estética é marcada pelo contraste marcante do compensado preto, a exposição proposital das camadas da madeira, os entalhes gráficos e o uso da técnica secular do pinus carbonizado pelo fogo.</p>
                <p>Não copiamos. Criamos peças com identidade autoral, feitas para se destacarem em qualquer ambiente de arquitetura contemporânea.</p>
            </div>
        `;
    }

    // 4. LÓGICA DO MODAL DE PRODUTO
    function abrirModal(produto, imagemExibida) {
        produtoSelecionadoModal = produto;
        if (inputQtd) inputQtd.value = 1;

        const listaImagens = Array.isArray(produto.imagens) ? produto.imagens : [produto.imagem];
        const imagemInicial = imagemExibida || listaImagens[0];

        if (modalNome) modalNome.textContent = produto.nome;
        if (modalMaterial) modalMaterial.textContent = `MATERIAL: ${produto.material.toUpperCase()}`;
        if (modalMedidas) modalMedidas.textContent = `DIMENSÕES: ${produto.largura}cm x ${produto.altura}cm`;
        if (modalDescricao) modalDescricao.textContent = produto.descricao;
        if (modalPreco) modalPreco.textContent = `R$ ${produto.preco.toFixed(2).replace('.', ',')}`;

        if (modalImgPrincipal) {
            modalImgPrincipal.src = imagemInicial;
            modalImgPrincipal.onerror = () => { modalImgPrincipal.src = 'https://via.placeholder.com/400/eadecc/1a1a1a?text=KA-M%C3%83O'; };
        }

        if (modalMiniaturas) {
            modalMiniaturas.innerHTML = '';
            listaImagens.forEach((imgUrl) => {
                const miniatura = document.createElement('div');
                miniatura.className = `miniatura-item ${imgUrl === imagemInicial ? 'active' : ''}`;
                miniatura.innerHTML = `<img src="${imgUrl}" onerror="this.src='https://via.placeholder.com/100/eadecc/1a1a1a?text=KA-M%C3%83O'">`;

                miniatura.addEventListener('click', () => {
                    document.querySelectorAll('.miniatura-item').forEach(m => m.classList.remove('active'));
                    miniatura.classList.add('active');
                    if (modalImgPrincipal) modalImgPrincipal.src = imgUrl;
                });

                modalMiniaturas.appendChild(miniatura);
            });
        }

        if (modal) modal.classList.add('active');
    }

    if (modalFechar) {
        modalFechar.addEventListener('click', () => {
            modal.classList.remove('active');
        });
    }

    if (btnQtdMenos) {
        btnQtdMenos.addEventListener('click', () => {
            let val = parseInt(inputQtd.value);
            if (val > 1) inputQtd.value = val - 1;
        });
    }

    if (btnQtdMais) {
        btnQtdMais.addEventListener('click', () => {
            let val = parseInt(inputQtd.value);
            inputQtd.value = val + 1;
        });
    }

    if (btnAdicionarCarrinho) {
        btnAdicionarCarrinho.addEventListener('click', () => {
            if (!produtoSelecionadoModal) return;
            const qtd = parseInt(inputQtd.value);
            adicionarDiretoCarrinho(produtoSelecionadoModal, qtd);
            if (modal) modal.classList.remove('active');
        });
    }

    function adicionarDiretoCarrinho(produto, quantidade) {
        const itemExistente = carrinho.find(item => item.id === produto.id);

        if (itemExistente) {
            itemExistente.quantidade += quantidade;
        } else {
            carrinho.push({
                id: produto.id,
                nome: produto.nome,
                preco: produto.preco,
                quantidade: quantidade
            });
        }

        atualizarResumoTopo();
    }

    // 5. ATUALIZAR RESUMO DO CARRINHO NO TOPO + BARRA DE FINALIZAR
    function atualizarResumoTopo() {
        const totalItensDiferentes = carrinho.length;
        const totalQuantidadeGeral = carrinho.reduce((acc, item) => acc + item.quantidade, 0);
        const valorTotalGeral = carrinho.reduce((acc, item) => acc + (item.preco * item.quantidade), 0);

        if (resumoProdutosQtd) resumoProdutosQtd.textContent = `${totalItensDiferentes} ${totalItensDiferentes === 1 ? 'item' : 'itens'}`;
        if (resumoQtdTotal) resumoQtdTotal.textContent = totalQuantidadeGeral;
        if (resumoValorTotal) resumoValorTotal.textContent = `R$ ${valorTotalGeral.toFixed(2).replace('.', ',')}`;

        if (barraFinalizar) {
            barraFinalizar.style.display = totalQuantidadeGeral > 0 ? 'flex' : 'none';
        }
        if (barraTotal) {
            barraTotal.textContent = `${totalQuantidadeGeral} ${totalQuantidadeGeral === 1 ? 'item' : 'itens'} — R$ ${valorTotalGeral.toFixed(2).replace('.', ',')}`;
        }
    }

    // 6. ABRIR MODAL DE CHECKOUT (FINALIZAR PEDIDO)
    if (btnFinalizarPedido) {
        btnFinalizarPedido.addEventListener('click', () => {
            if (carrinho.length === 0) return;

            checkoutResumoItens.innerHTML = carrinho.map(item =>
                `${item.quantidade}x ${item.nome} — R$ ${(item.preco * item.quantidade).toFixed(2).replace('.', ',')}`
            ).join('<br>');

            if (modalCheckout) modalCheckout.classList.add('active');
        });
    }

    if (checkoutFechar) {
        checkoutFechar.addEventListener('click', () => {
            modalCheckout.classList.remove('active');
        });
    }

    // 7. ENVIAR PEDIDO: POST pro n8n + redireciona pro WhatsApp (wa.me)
    if (checkoutEnviar) {
        checkoutEnviar.addEventListener('click', async () => {
            const nome = checkoutNome.value.trim();
            const endereco = checkoutEndereco.value.trim();

            if (!nome || !endereco) {
                alert("Por favor, preencha nome e endereço!");
                return;
            }

            const textoOriginal = checkoutEnviar.innerText;
            checkoutEnviar.innerText = "Enviando...";
            checkoutEnviar.disabled = true;

            const valorTotalGeral = carrinho.reduce((acc, item) => acc + (item.preco * item.quantidade), 0);

            // 7.1 Envia pedido pro n8n (grava no banco)
            try {
                const resp = await fetch(URL_WEBHOOK_N8N, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        cliente: nome,
                        endereco: endereco,
                        itens: carrinho,
                        total: valorTotalGeral,
                        data: new Date().toISOString()
                    })
                });
                if (!resp.ok) console.error("n8n respondeu com erro:", resp.status);
            } catch (erro) {
                console.error("Erro ao enviar para o n8n:", erro);
            } finally {
                checkoutEnviar.innerText = textoOriginal;
                checkoutEnviar.disabled = false;
            }

            // 7.2 Monta mensagem e redireciona pro WhatsApp
            const listaItensTexto = carrinho.map(item =>
                `${item.quantidade}x ${item.nome}`
            ).join('\n');

            const textoMsg = `Olá! Fiz um pedido na KA-MAO:\n\n` +
                              `*Cliente:* ${nome}\n` +
                              `*Endereço:* ${endereco}\n\n` +
                              `*Itens:*\n${listaItensTexto}\n\n` +
                              `*Total:* R$ ${valorTotalGeral.toFixed(2).replace('.', ',')}\n\n` +
                              `Aguardando confirmação!`;

            const linkWhatsApp = `https://wa.me/${NUMERO_WHATSAPP}?text=${encodeURIComponent(textoMsg)}`;

            window.location.href = linkWhatsApp;
        });
    }

    // DISPARO INICIAL DA APLICAÇÃO
    carregarProdutosDoJSON();
});
