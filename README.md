# Elo Locações

Primeira versão local para piloto. Node.js 24, Express, SQLite, Inter e Lucide. O navegador recebe os registros da locadora em uma consulta. Fotos e documentos ficam no SQLite e só são buscados ao abrir cada arquivo. Uma gravação verifica a versão da base para detectar alterações concorrentes. O limite atual do conjunto JSON por empresa é 6 MB, sem incluir os arquivos. Reavaliar antes de crescer.

## Windows 10/11

Instale o Docker Desktop com WSL 2 e contêineres Linux. Abra o Docker Desktop e aguarde o mecanismo ficar pronto. Instale o Git para Windows. Feche as abas antigas e rode no PowerShell o comando a seguir. A primeira instalação exige internet.

```powershell
$p="$env:LOCALAPPDATA\EloLocacoes\codigo"; if(Test-Path "$p\.git"){git -C "$p" pull --ff-only}else{git clone https://github.com/laurohjr2/Elolocacoes.git "$p"}; if($LASTEXITCODE -eq 0){powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$p\GitHub.ps1"}
```

Alternativa sem script, também para atualizar após backup, mantendo o nome de projeto elo.

```powershell
docker compose -p elo up -d --build
Start-Process http://127.0.0.1:3080
```

A primeira pessoa que abrir o sistema define a conta principal. Cadastre-a imediatamente, use senha exclusiva e guarde-a em gerenciador de senhas. Não há recuperação por e-mail. O acesso é local, na porta 3080. Para parar e retomar, use docker compose -p elo stop e docker compose -p elo start. Não remova o volume elo_base. O Docker precisa estar ativo. Para diagnosticar use docker compose -p elo logs --tail 50.

## Cópia de segurança

Na pasta do projeto, com o Docker ligado, feche as abas e execute estes comandos. Confira o resultado de cada etapa antes de continuar.

```powershell
docker compose -p elo stop
docker compose -p elo cp elo:/app/data/elo.db ".\elo-$(Get-Date -Format yyyyMMdd-HHmmss).db"
docker compose -p elo start
```

A cópia contém documentos e dados de todas as locadoras. Guarde-a criptografada fora da máquina. Para testar restauração em uma instalação separada e vazia, construa a imagem e crie o volume, depois importe a cópia sem sobrescrever nenhuma base em uso.

```powershell
docker compose -p elo create --build
docker compose -p elo cp .\copia.db elo:/app/data/elo.db
docker compose -p elo run --rm --user root elo chown node:node /app/data/elo.db
docker compose -p elo start
```

## Primeiro aluguel

1. Em Configurações personalize a marca, o administrador e a chave Pix. A conta principal pode criar, suspender e reativar locadoras independentes na mesma instalação. Cada uma possui um usuário. Para acessar outra empresa, saia e entre com a conta dela.
2. Cadastre proprietário e motorista. Use o lápis para anexar novos documentos, consultar ou remover anexos. Use JPG, PNG ou PDF até 4 MB por arquivo. Para logo apenas JPG ou PNG.
3. Cadastre o veículo. O catálogo local sugere modelos e aceita texto livre. Os anos são sugestões gerais. A diária sugere o valor semanal multiplicado por sete.
4. Crie a locação. O período inclui horário de Brasília. Cada fração de 24 horas conta como uma diária. A primeira parcela vence na retirada e cobre até o próximo dia semanal escolhido. As demais vencem nesse dia, com fração proporcional no fim. O total usa a semana dividida por sete sem arredondar a diária intermediária. Ajuste a devolução manualmente para prazo personalizado. O percentual de repasse sugerido é 70%, editável. O sistema não aplica juros. A caução fica separada da receita.
5. Abra o código LOC para registrar vistorias de saída e retorno. Salve fotos, observações e áreas afetadas. Use Gerar contrato e escolha salvar em PDF no navegador. A minuta precisa de revisão jurídica. Imprima uma cópia para preservar os dados originais, pois os cadastros podem mudar.
6. O recebimento é integral na data atual, sem estorno na interface. Confira antes de confirmar. Finalizar libera o veículo e mantém todas as cobranças previstas, inclusive futuras. Não use para rescindir antecipadamente sem conferir o acerto. O WhatsApp abre um lembrete para envio manual se o motorista tiver telefone brasileiro com DDD.
7. Repasses usam o mês de vencimento de aluguéis baixados, deduzindo despesas de manutenção concluída e a taxa de gestão. Frota mostra a posição atual. O olho mascara valores monetários na interface e bloqueia a exportação de relatórios. Não protege textos livres, anexos ou acesso à base.

## Desenvolvimento

Com Node.js 24, execute npm ci, node --test e npm start. Sem NODE_ENV=production, npm start abre demonstração temporária com dados fictícios, sem autenticação inicial. Nunca use dados reais nesse modo. A instalação Docker usa produção e banco persistente.

## Antes de comercializar

Manter o piloto restrito ao computador local. Priorizar regras de juros e estorno, devolução antecipada, histórico imutável de contratos, repasses liquidados, perfis e auditoria. Para publicar, implementar TLS, recuperação de acesso, controle de sessões, verificação de anexos, política LGPD e backups automáticos com testes de restauração. Migrar os registros para tabelas relacionais indexadas por empresa, com paginação e testes de carga. Avaliar PostgreSQL para concorrência. A central atual não administra computadores remotos nem cobra assinaturas.

## Atualização da tela Nova locação

Faça o backup descrito acima antes de atualizar. Extraia os arquivos na pasta anterior, ao lado de Instalar.ps1, substituindo o código. Rode o mesmo instalador com Docker Desktop ativo. O projeto elo reutiliza o volume existente. Confira a tela com Ctrl + F5.

Use o campo Marca e modelo digitando a marca ou parte do modelo. Selecione com clique ou setas e Enter. Texto livre continua disponível. Em Nova locação, o prazo inicial é de um mês, com limite no último dia do mês de destino. A lista de veículos considera o intervalo informado e exclui os que estão em oficina. Os valores de multas e a franquia são condições contratuais, sem lançamento automático. Contratos anteriores sem hora são interpretados à meia-noite e mantêm o vencimento semanal da retirada.

## Versão 3 • Frota e contratos

Para atualizar a instalação Docker anterior, feche as abas do sistema e abra o Docker Desktop. Para atualização manual a partir do clone, use git pull --ff-only. Pelo PowerShell na pasta execute:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Atualizar.ps1
```

O script procura o projeto Docker elo, prepara a imagem, para o contêiner, copia a base para %LOCALAPPDATA%\EloLocacoes\Backups e verifica o tamanho antes de atualizar. Proteja os backups. A cópia inclui documentos pessoais e links de aceite. Não exclua o volume. Para primeira instalação use Instalar.ps1.

### Veículos

- Selecione o proprietário e digite a marca. O modelo é filtrado pela marca. Ambos aceitam texto livre. A diária e a semana padrão são independentes. Em uma locação, a semanal é sugerida e a diária contratual continua sendo a semanal dividida por sete.
- Preencher pela placa consulta somente a frota da empresa. Usa a UF, o último dígito da placa e o ano corrente. Datas conflitantes ou ausentes exigem preenchimento manual. Confira o calendário oficial. Notificações inclui prazos em até 30 dias e manutenção em até 500 km.
- Arquivos JPG, PNG e PDF até 4 MB cada. Escolha a categoria antes de selecionar os arquivos. Em CRLV, use Ler e preencher para selecionar os dados reconhecidos. A leitura é local, somente da primeira página. Confira o resultado. Os arquivos são enviados ao salvar.
- Taxa percentual sugere o repasse complementar na nova locação. Em valor fixo mensal, a taxa é proporcional aos dias ativos com limite de 30 dias e pode gerar saldo negativo. A primeira configuração de taxa fixa do grupo é usada no mês.


### Contratos

Clique em LOC e depois em Gerar contrato. Confira os dados da minuta e preencha o foro. A mora começa em zero para revisão. Os ajustes não mudam o financeiro. Salvar versão registra o texto e os campos. Acesse o texto original em Visualizar na linha da versão. O formulário usa o cadastro atual das partes. Valide as condições com um profissional jurídico antes de contratar.

Cada versão tem um link de acesso por 30 dias. Quem possuir o link poderá ler o documento e declarar aceite com o nome do motorista. O registro indica versão e horário do servidor, sem validação de identidade ou certificado. Para demonstração local, use uma janela privada sem sessão administrativa. O endereço local não abre em outro dispositivo. Não exponha o Docker diretamente à internet. Revogar desativa o link. Atualizar consulta os aceites. WhatsApp abre a conversa com o texto para revisão e envio manual.

Anexe comprovantes e documentos assinados em Documentos da locação. Cadastre a infração pela página do contrato para vinculá-la ao veículo e ao motorista. Contratos com pagamentos, vistorias, multas vinculadas, documentos ou versões salvas não podem ser excluídos pela interface.

## Versão 4 • Leitura e cadastros

Use o mesmo Atualizar.ps1 da seção anterior. A instalação reaproveita o volume do projeto elo. Após atualizar, recarregue com Ctrl + F5.

- Em Frota, anexe um CRLV em PDF, PNG ou JPG. Em cada linha, ajuste a categoria e clique em Ler e preencher. É possível reler arquivos salvos. A leitura usa a primeira página. Confira placa, marca, modelo, ano do modelo, cor, Renavam, chassi, combustível e UF. A janela mostra os dados reconhecidos e as conversões usadas pelo cadastro. Conflitos com campos já digitados começam desmarcados. Cancelar não altera os campos. Só o botão Salvar envia o arquivo ao servidor.
- Motoristas e Proprietários têm páginas próprias para inclusão e edição. Use a categoria CNH e confira os campos reconhecidos antes de aplicar. A leitura da CNH é experimental e varia conforme layout e nitidez. Outros tipos de anexo ficam disponíveis para consulta manual. Documentos antigos sem categoria aparecem como Outro e podem ser reclassificados.
- Ao cadastrar uma empresa, os dados pessoais lidos da CNH são oferecidos para o representante. Use o campo Foro para sugerir a cidade do contrato. O cadastro bancário não realiza transações.
- Em Manutenção, selecione o veículo, tipo, data, quilometragem de execução, custo, oficina, próxima quilometragem e situação. Agendada e Em oficina não avançam o odômetro. Concluída atualiza a quilometragem sem reduzi-la. A próxima troca de óleo e a próxima revisão atualizam a frota. Use a edição da frota para corrigir o odômetro se necessário. Excluir o registro de manutenção não diminui o odômetro.
- Alertas consideram até 500 km para a próxima manutenção, 30 dias para IPVA e licenciamento e 7 dias para serviços agendados.

## Importação local do lote de dezembro de 2026

Coloque os cinco relatórios originais na pasta Downloads (ou passe -PastaPDF com o diretório ao GitHub.ps1). O importador é específico para o layout desse lote. Os dados não são enviados ao GitHub. Sem os arquivos o programa é instalado normalmente. A instalação antiga no projeto Docker elo mantém o volume e cria backup antes da atualização. Guarde a senha aleatória de teste2026 exibida uma única vez. Em uma instalação vazia a primeira conta será administradora. Repetir o comando preserva a conta de teste.

Em Relatórios escolha Repasses e a competência. A visão histórica prioriza o resumo de dezembro e o extrato individual de novembro. A opção de recalcular usa os lançamentos atuais. O financeiro não discrimina juros e a semanal importada é estimada pela diária vezes sete. Os títulos originais substituem o cronograma automático. Atrasos no painel seguem a data de vencimento. Os dados bancários do relatório devem ser conferidos antes de qualquer pagamento. Marcar pago só registra a baixa local. O filtro do proprietário também limita o resumo e o CSV.

## Equipe e aparência

Na conta administradora da locadora, abra Configurações → Usuários da equipe. Os acessos adicionais compartilham a base operacional, inclusive dados pessoais, documentos e financeiro. Só a conta administradora gerencia a equipe e edita os dados da locadora. A conta principal da instalação continua responsável por gerenciar locadoras. O login deve ser único na instalação. Editar ou inativar encerra as sessões do usuário no servidor. Inativos podem ser reativados. O histórico mantém criação, edição, entradas, inativação e reativação dos membros. Não registra cada operação na frota ou no financeiro.

Configurações → Gerencial · Aparência permite escolher uma imagem e um layout para cada modo. A preferência fica neste navegador e é compartilhada por quem usa o mesmo perfil de navegador, inclusive na tela de login. As imagens são ilustrações geradas para o tema, sem vínculo com a frota cadastrada.
