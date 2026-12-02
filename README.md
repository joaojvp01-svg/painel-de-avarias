# Painel de Avarias · CD Barueri

Site estático do Projeto de Redução de Avarias (PremieRpet · CD Barueri). Não precisa de servidor, banco de dados nem instalação: é HTML, CSS e JavaScript.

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

## Atualizar os números
1. Abra o site e vá em **Atualizar dados**.
2. Arraste a planilha no quadro certo:
   - **Consolidado** (diária). Aceita o 1º e o 2º semestre juntos ou separados; soma aos pedidos já guardados.
   - **Itens (Lincros)**: DetalhesItemRota ou o consolidado de itens do Power Query.
   - **Avarias do CD**: planilhas "Avaria CD 40 - SP" e "avarias CD 40 - PR" (mantenha SP ou PR no nome).
3. O painel do seu computador muda na hora. Para todos verem:
   - clique em **Baixar arquivos de dados** (gera um .zip com a pasta `data`);
   - no GitHub, substitua os arquivos da pasta `data` pelos do .zip (*Add file › Upload files*, arraste os 4 arquivos para dentro de `data/` e confirme o *commit*);
   - a Vercel publica a nova versão em cerca de 1 minuto.

As planilhas nunca saem do computador: a leitura é feita no navegador e só os resultados (JSON) vão para a pasta `data`.

## Arquivos
```
index.html                 página
assets/css/premier.css     identidade visual (cores, fontes Sora e Roboto)
assets/css/app.css         layout
assets/img/                logos PremieRpet e fotos dos pets
assets/fonts/              Sora e Roboto (locais, não dependem de internet externa)
assets/js/vendor/d3.v7.min.js
assets/js/dados.js         carrega a pasta data e guarda atualizações locais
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
