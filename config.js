// Configuração do mashup. Só isto muda entre ambientes.
window.SES_CONFIG = {
  host: "https://nordica-saas-capacity.us.qlikcloud.com",
  appId: "b1cc46df-cf0c-4507-9614-37623844e85e",
  // Client ID do OAuth client "Single-page app" criado em Administration > OAuth.
  // Não é segredo: clients SPA não têm secret.
  clientId: "01a288b29ba6583b7cbd87f130914289",
  // Endereço do Worker do assistente (worker/worker.js). Vazio = só o construtor guiado.
  assistantUrl: "https://ses-assistente.arthur-utiyama.workers.dev"
};
