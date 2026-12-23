# Ditado por voz em tempo real (`@local/voice-dictation`)

Plugin do DeepSeek Harness que adiciona um microfone ao compositor para ditar
texto no rascunho usando o **ElevenLabs Scribe Realtime**.

Compatível com a linha **0.4 do DeepSeek Harness**, a partir de
`0.4.0-alpha.1` (`engines.dsh: ^0.4.0-alpha.1`). Para DSH 0.3.x, use a versão
anterior do plugin, [`v2.0.1`](https://github.com/locdown2311/dsh-voice-dictation/releases/tag/v2.0.1).

- **Português primeiro**: começa em `Português (Brasil e Portugal)`.
- **Outras línguas**: o menu de opções oferece 30 idiomas e `Detectar
  automaticamente`; as línguas são enviadas ao Scribe como códigos ISO.
- **Transcrição ao vivo**: acima do compositor, um painel mostra o texto
  confirmado, as palavras provisórias em itálico, o nível do microfone, o estado
  da conexão e o tempo decorrido. O painel é um cartão compacto (até 540 px)
  junto ao canto direito do compositor; as opções usam um cartão menor (até
  400 px). Nada é enviado automaticamente ao agente.
- **Inserção segura no rascunho**: ao clicar em **Parar e inserir**, o texto
  confirmado é inserido na posição capturada no início do ditado. Se o rascunho
   tiver mudado nesse meio-tempo, o painel preserva o texto e oferece
   **Inserir no rascunho**, **Copiar** e **Descartar** (com confirmação).

## Instalação

O plugin não tem dependências npm próprias para instalar nem etapa de build.
Clone o repositório e instale a pasta como bundle local no DeepSeek Harness:

```sh
git clone https://github.com/locdown2311/dsh-voice-dictation.git
```

1. No DeepSeek Harness, abra **Plugins → Adicionar plugin** (ou
   `plugin_manager` → `install_bundle`) e escolha a pasta `dsh-voice-dictation`.
2. Confirme que o bundle está ativo. O microfone e o ícone de ajustes aparecem
   no compositor.
3. Se você já tiver instalado uma versão anterior como `@local/voice-dictation`,
   remova ou substitua esse vínculo antes de instalar a pasta clonada.

Para rodar os testes (requer Node.js 22 ou mais recente):

```sh
npm test
```

### Instalar direto do GitHub

Quando o gerenciador pedir um pacote GitHub, use o repositório com a tag da
versão:

```text
github:locdown2311/dsh-voice-dictation#v2.1.0
```

O pacote não precisa de build nem de dependências npm próprias; os arquivos
versionados já são os arquivos executáveis pelo Harness.

### Se a reinstalação falhar com `EPERM`

Se uma instalação anterior tiver sido interrompida, pode sobrar um vínculo
(junction) quebrado em `node_modules\@local\voice-dictation`. Feche o DeepSeek
Harness, confirme que o caminho é um junction antigo do plugin e remova apenas
esse vínculo antes de instalar novamente:

```powershell
# Verifique o destino antes de remover
Get-Item "$env:DSH_PROFILE_DIR\node_modules\@local\voice-dictation" |
  Select-Object FullName, LinkType, Target

# Remove somente o junction; o destino não é apagado
cmd /c rmdir "$env:DSH_PROFILE_DIR\node_modules\@local\voice-dictation"
```

Depois disso, instale o bundle novamente. Os arquivos-fonte do repositório não
fazem parte desse vínculo e não devem ser removidos.

## Como usar

1. No compositor, clique no ícone de microfone (ao lado do seletor de modelo).
   Na primeira vez, o painel pede uma chave da API da ElevenLabs.
2. Crie uma chave em [elevenlabs.io → API keys](https://elevenlabs.io/app/settings/api-keys)
   — a ElevenLabs pode oferecer cota gratuita ou de teste; consulte o plano e
   os preços atuais na sua conta.
3. Cole a chave no campo e clique em **Validar e salvar**; o plugin confere a
   chave com a ElevenLabs antes de guardá-la. Depois clique em **Ditar agora**
   ou no microfone.
   Autorize o microfone para o DeepSeek Harness quando o sistema pedir.
4. Fale. As palavras provisórias aparecem em itálico/cinza e o texto confirmado
   em cor normal, em tempo real. O botão no painel ou o próprio microfone
   encerra a captura e finaliza a transcrição.
5. O texto é inserido no rascunho; revise e envie normalmente.

O ícone de ajustes ao lado do microfone abre as opções quando não há ditado em
andamento: idioma, substituição ou remoção da chave. `Esc` cancela um ditado
ativo ou fecha o painel de opções quando o foco está nele.

## Privacidade e credenciais

- A chave é salva pelo serviço de credenciais do Harness neste computador
  (`ELEVENLABS_API_KEY`) somente depois de a ElevenLabs aceitá-la, e **não é
  devolvida à página** depois de salva. A página só manipula a chave no campo
  de entrada enquanto você a digita ou cola. Se você já usa essa variável de
  ambiente, o plugin também a reconhece.
- O Host troca a chave por um token de uso único e curta duração para cada
  sessão (`POST /v1/single-use-token/realtime_scribe`). O navegador conecta ao
  WebSocket do ElevenLabs usando somente esse token.
- O áudio capturado é transmitido em tempo real ao ElevenLabs para
  reconhecimento. O plugin não grava nem armazena áudio; o rascunho só é
  alterado quando você para o ditado (ou pede para inserir na revisão).
- A chave também pode ser definida externamente em `ELEVENLABS_API_KEY`; nesse
  caso, pela interface do plugin ela aparece como fornecida pelo ambiente.
  Alterações de ambiente só valem após reiniciar o processo do Harness.

## Limitações

- Requer acesso à internet e uma chave/cota válidos do ElevenLabs Scribe
  Realtime. Erros de chave, cota, limite de taxa, rede e microfone são
  mostrados no painel em português (ou inglês, conforme o idioma do Harness).
- Requer Web Audio e WebSocket no renderer. No Electron do Harness é necessário
  permitir o microfone no sistema operacional.
- A sessão é encerrada se a página for ocultada, trocada de sessão ou o plugin
  for desativado/recarregado. O plugin não faz envio automático nem ativação por
  palavra-chave.
- Se a conexão cair ou o serviço retornar erro depois de já haver texto na
  tela, o painel de revisão conserva o trecho confirmado e também as palavras
  provisórias (em itálico), para você revisar, copiar ou inserir manualmente.
- A qualidade da pontuação e da transcrição depende do modelo do ElevenLabs e
  das condições do áudio (ruído, microfone, sotaque etc.).

## Se aparecer `quota_exceeded`

Esse código vem do WebSocket da ElevenLabs. Ele pode indicar cota/créditos de
reconhecimento de fala esgotados ou um limite temporário do serviço; não é uma
medição local de saldo. Se a conta continuar transcrevendo normalmente, o
aviso pode ter sido temporário ou específico daquela sessão. O plugin preserva
o texto já reconhecido para revisão. Para conferir créditos, uso por produto e
o histórico de requisições, consulte os painéis de uso e o log de requisições
da ElevenLabs na sua conta.

## Configuração opcional do Host

A linha do plugin em `cordis.patch.yml` aceita `apiBaseUrl`, `realtimeUrl`,
`modelId`, `commitStrategy` (`vad` por padrão ou `manual`),
`vadSilenceThresholdSecs` e `sampleRate`. Também é possível definir
`ELEVENLABS_API_BASE_URL`, `ELEVENLABS_REALTIME_URL` e
`ELEVENLABS_STT_MODEL_ID` no ambiente do processo. O modelo padrão é
`scribe_v2_realtime`.

O Host registra rotas autenticadas em `/local/voice-dictation/` (`status`,
`config`, `token` e `key`), usando a autenticação normal do WebServer do
Harness. Nenhuma chave é registrada em log.

## Desinstalação

Desative o plugin em **Plugins** ou remova o bundle. Para apagar também a
chave salva, abra as opções do microfone e use **Remover** antes de desativar,
ou remova `ELEVENLABS_API_KEY` do arquivo de credenciais do Harness.
