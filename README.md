# Painel de Avarias · CD Barueri

Site do Projeto de Redução de Avarias (PremieRpet · CD Barueri), em HTML, CSS e JavaScript, publicado na Vercel. Os dados enviados pelo site ficam gravados no **Upstash Redis**, então todos veem os mesmos números assim que uma planilha é enviada.

## O que tem no site
- **Mês da implantação** e **Mês da NF original**: indicadores, gráfico mensal, gráfico diário, relação mensal, canal/transportadora e detalhamento por nota.
- **Clientes**: ranking e tabela por razão social, com os pedidos de cada cliente.
- **Motivos**: avarias do CD devolvidas às fábricas (Dourado-SP e Paraná-PR) por motivo, mês, item e embalagem.
- **Itens**: itens dos pedidos implantados (relatório DetalhesItemRota da Lincros).
- **Atualizar dados**: lê as planilhas Excel no próprio navegador.
- **Baixar relatório**: gera um HTML com gráficos e resumos (abra e use Imprimir › Salvar como PDF).

## Publicar (GitHub + Vercel)
1. Crie um repositório no GitHub (ex.: `painel-avarias`) e envie **todo o conteúdo desta pasta** (index.html, assets, data, vercel.json, README.md).
2. Na Vercel: *Add New › Project*, escolha o repositório. Framework: **Other**. Não há comando de build nem pasta de saída (deixe em branco). Clique em *Deploy*.
3. Pronto: o endereço fica como `painel-avarias.vercel.app` (ou o nome que você escolher).

Para testar no computador antes de publicar, abra a pasta com um servidor simples (o navegador bloqueia a leitura da pasta `data` se abrir o index.html com duplo clique). Ex.: extensão *Live Server* do VS Code.

## Ligar o banco de dados (Upstash) — uma vez só
1. Na Vercel, abra o projeto › **Storage** › *Create Database* (ou *Connect Store*) › **Upstash › Redis** (plano gratuito) e conecte ao projeto. A Vercel cria sozinha as variáveis `KV_REST_API_URL` e `KV_REST_API_TOKEN`.
   - Se for usar um banco Upstash que já existe (ex.: o do Controle de Reentregas), pode: o painel grava tudo com o prefixo `painel-avarias:` e não mistura com os outros apps.
2. Em **Settings › Environment Variables**, crie `SENHA_ATUALIZACAO` com a senha que os responsáveis vão usar para enviar planilhas.
3. Em **Deployments**, clique em *Redeploy* para a Vercel aplicar as variáveis.
4. Abra o site › **Atualizar dados**: o quadro deve mostrar **Dados compartilhados** (ponto verde).

Consultar o painel não pede senha. A senha é pedida só para enviar planilhas, uma vez por computador (botão *Bloquear envio neste computador* para esquecer).

## Atualizar os números
1. Abra o site e vá em **Atualizar dados**. Informe a senha, se pedido.
2. Arraste a planilha no quadro certo:
   - **Consolidado** (diária). Aceita o 1º e o 2º semestre juntos ou separados; soma aos pedidos já guardados.
   - **Itens (Lincros)**: DetalhesItemRota ou o consolidado de itens do Power Query.
   - **Avarias do CD**: planilhas "Avaria CD 40 - SP" e "avarias CD 40 - PR" (mantenha SP ou PR no nome).
3. Ao aparecer "Todos já veem os novos números", está publicado. Não é preciso mexer no GitHub.

As planilhas não saem do computador: a leitura é feita no navegador e só os resultados (compactados) vão para o banco.

**Sem o banco conectado** o site continua funcionando: os envios ficam só no computador de quem enviou, e para todos verem é preciso clicar em **Baixar arquivos de dados** e substituir a pasta `data` no GitHub. A pasta `data` também serve de base inicial e de cópia de segurança.

## Arquivos
```
index.html                 página
api/dados.js               função da Vercel que lê e grava os dados no Upstash
assets/css/premier.css     identidade visual (cores, fontes Sora e Roboto)
assets/css/app.css         layout
assets/img/                logos PremieRpet e fotos dos pets
assets/fonts/              Sora e Roboto (locais, não dependem de internet externa)
assets/js/vendor/d3.v7.min.js
assets/js/dados.js         carrega os dados (Upstash, pasta data ou cópia local) e grava os envios
assets/js/calculos.js      indicadores
assets/js/leitor-xlsx.js   leitura das planilhas e regras de classificação
assets/js/graficos.js      gráficos
assets/js/painel.js        telas
assets/js/relatorio.js     relatório para baixar
assets/js/atualizar.js     aba Atualizar dados
data/                      ocorrencias.json, itens.json, avarias_cd.json, meta.json
```

## Regras principais
- Ano de 2026. Mês da implantação = mesmo critério do Relatório de Entregas.
- Avaria/falta pela observação do pedido implantado; "problema de fabricação" conta como avaria; "não reconhecimento de entrega" e "reposição sem motivo" como falta.
- Peso = peso líquido do pedido implantado. Cliente = razão social (coluna B do Consolidado).
- Avarias do CD: motivo = coluna Tipo da aba LISTA; mês = data do lançamento.
