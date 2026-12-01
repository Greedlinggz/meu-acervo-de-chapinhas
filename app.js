const SUPABASE_URL = "https://qljhlvbrmibwzjkkrnfk.supabase.co";
const SUPABASE_KEY = "sb_publishable_shSQTOvEcRxeOefU1f_kmg_4yB2I_BB";
const PHOTO_BUCKET = "chapinhas";
const MAX_PHOTO_SIZE = 10 * 1024 * 1024;
const PHOTO_TYPES = {
  "image/jpeg":"jpg",
  "image/png":"png",
  "image/webp":"webp",
  "image/gif":"gif"
};

const $app = document.getElementById("app");
const sessionKey = "chapinhas-session";
const localRecordsKey = "chapinhas-records";
let session = JSON.parse(localStorage.getItem(sessionKey) || "null");
let records = [];
let pendingLocalRecords = JSON.parse(localStorage.getItem(localRecordsKey) || "[]");
let recordsLoading = false;
let localImportDismissed = false;
const paintBrands = ["Lazzuril", "Brazilian", "Weg", "Maquina"];
let mode = "login";
let editing = null;
let filterOpen = false;
let profilePhotoPreviewUrl = null;

const carBrands = ["Abarth","Acura","Alfa Romeo","Audi","BAIC","BMW","BYD","CAOA Chery","Changan","Chery","Chevrolet","Chrysler","Citroën","Dodge","Ferrari","Fiat","Ford","GAC","Geely","Genesis","GWM","Honda","Hyundai","JAC Motors","Jaecoo","Jaguar","Jeep","Kia","Lamborghini","Land Rover","Lexus","Lifan","Maserati","Mazda","Mercedes-Benz","MG","Mini","Mitsubishi","Nissan","Omoda","Peugeot","Porsche","Ram","Renault","Seat","Škoda","Subaru","Suzuki","Toyota","Troller","Volkswagen","Volvo"];

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;" }[c]));
}

function clearProfilePhotoPreview() {
  if (profilePhotoPreviewUrl) URL.revokeObjectURL(profilePhotoPreviewUrl);
  profilePhotoPreviewUrl = null;
}

function isAdult(birthDate) {
  if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(String(birthDate || ""))) return false;
  const [year, month, day] = birthDate.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return false;
  const today = new Date();
  let age = today.getFullYear() - year;
  if (today.getMonth() + 1 < month || (today.getMonth() + 1 === month && today.getDate() < day)) age -= 1;
  return age >= 18;
}

async function requestJson(url, options) {
  let response;
  try {
    response = await fetch(url, options);
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error("Não foi possível conectar ao Supabase. Verifique a conexão e o status do projeto.");
    }
    throw error;
  }
  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  if (!response.ok) {
    const message = typeof data === "object" && data
      ? data.msg || data.message || data.error_description || data.details || data.hint
      : data;
    const error = new Error(message || `A solicitação ao Supabase falhou (HTTP ${response.status}).`);
    error.status = response.status;
    throw error;
  }
  return data;
}

async function auth(endpoint, body) {
  return requestJson(`${SUPABASE_URL}/auth/v1/${endpoint}`, {
    method:"POST",
    headers:{ apikey:SUPABASE_KEY, "Content-Type":"application/json" },
    body:JSON.stringify(body)
  });
}

async function updateAuthProfile(userMetadata, canRefresh = true) {
  if (!session?.access_token) throw new Error("Sua sessão expirou. Entre novamente.");
  try {
    return await requestJson(`${SUPABASE_URL}/auth/v1/user`, {
      method:"PUT",
      headers:{
        apikey:SUPABASE_KEY,
        Authorization:`Bearer ${session.access_token}`,
        "Content-Type":"application/json"
      },
      body:JSON.stringify({ data:userMetadata })
    });
  } catch (error) {
    if (error.status === 401 && canRefresh && session.refresh_token) {
      session = await auth("token?grant_type=refresh_token", { refresh_token:session.refresh_token });
      localStorage.setItem(sessionKey, JSON.stringify(session));
      return updateAuthProfile(userMetadata, false);
    }
    throw error;
  }
}

async function databaseRequest(path, options = {}, canRefresh = true) {
  if (!session?.access_token) throw new Error("Sua sessão expirou. Entre novamente.");
  const headers = {
    apikey:SUPABASE_KEY,
    Authorization:`Bearer ${session.access_token}`,
    ...(options.body ? { "Content-Type":"application/json" } : {}),
    ...options.headers
  };
  try {
    return await requestJson(`${SUPABASE_URL}/rest/v1/${path}`, { ...options, headers });
  } catch (error) {
    if (error.status === 401 && canRefresh && session.refresh_token) {
      session = await auth("token?grant_type=refresh_token", { refresh_token:session.refresh_token });
      localStorage.setItem(sessionKey, JSON.stringify(session));
      return databaseRequest(path, options, false);
    }
    throw error;
  }
}

async function storageRequest(path, options = {}, canRefresh = true) {
  if (!session?.access_token) throw new Error("Sua sessão expirou. Entre novamente.");
  const headers = {
    apikey:SUPABASE_KEY,
    Authorization:`Bearer ${session.access_token}`,
    ...(typeof options.body === "string" ? { "Content-Type":"application/json" } : {}),
    ...options.headers
  };
  try {
    return await requestJson(`${SUPABASE_URL}/storage/v1/${path}`, { ...options, headers });
  } catch (error) {
    if (error.status === 401 && canRefresh && session.refresh_token) {
      session = await auth("token?grant_type=refresh_token", { refresh_token:session.refresh_token });
      localStorage.setItem(sessionKey, JSON.stringify(session));
      return storageRequest(path, options, false);
    }
    throw error;
  }
}

function encodeStoragePath(path) {
  return path.split("/").map(encodeURIComponent).join("/");
}

function resolveStorageUrl(path) {
  if (/^https?:\/\//i.test(path)) return path;
  if (path.startsWith("/storage/v1/")) return `${SUPABASE_URL}${path}`;
  return `${SUPABASE_URL}/storage/v1/${path.replace(/^\/+/, "")}`;
}

async function uploadPhoto(file, userId, folder = "") {
  if (!PHOTO_TYPES[file.type]) {
    throw new Error("Use uma imagem JPG, PNG, WebP ou GIF.");
  }
  if (file.size > MAX_PHOTO_SIZE) {
    throw new Error("A imagem deve ter no máximo 10 MB.");
  }
  const path = [userId,folder,`${crypto.randomUUID()}.${PHOTO_TYPES[file.type]}`].filter(Boolean).join("/");
  await storageRequest(`object/${PHOTO_BUCKET}/${encodeStoragePath(path)}`, {
    method:"POST",
    headers:{ "Content-Type":file.type, "x-upsert":"false" },
    body:file
  });
  return path;
}

async function createSignedPhotoUrls(paths) {
  const uniquePaths = [...new Set(paths.filter(Boolean))];
  if (!uniquePaths.length) return new Map();
  const result = await storageRequest(`object/sign/${PHOTO_BUCKET}`, {
    method:"POST",
    body:JSON.stringify({ expiresIn:3600, paths:uniquePaths })
  });
  if (!Array.isArray(result) || result.length !== uniquePaths.length) {
    throw new Error("O Supabase não retornou os links das fotos.");
  }
  const urls = new Map();
  result.forEach((item, index) => {
    if (item.error) {
      throw new Error(item.error.message || "Não foi possível acessar uma das fotos.");
    }
    const signedUrl = item.signedURL || item.signedUrl;
    if (!signedUrl) throw new Error("O Supabase não retornou um link válido para uma foto.");
    urls.set(uniquePaths[index], resolveStorageUrl(signedUrl));
  });
  return urls;
}

async function deletePhoto(path) {
  await storageRequest(`object/${PHOTO_BUCKET}`, {
    method:"DELETE",
    body:JSON.stringify({ prefixes:[path] })
  });
}

function currentUserId() {
  if (!session?.user?.id) throw new Error("Não foi possível identificar sua conta. Entre novamente.");
  return session.user.id;
}

function showSyncMessage(message = "", type = "success") {
  const el = document.getElementById("sync-status");
  if (el) el.innerHTML = message ? `<p class="alert ${type}">${esc(message)}</p>` : "";
}

async function loadRecords() {
  recordsLoading = true;
  applyFilters();
  showSyncMessage("Sincronizando acervo...");
  try {
    records = await databaseRequest("chapinhas?select=id,user_id,nome,fabricante_tinta,codigo_cor,marca_veiculo,modelo_veiculo,ano_veiculo,acabamento,localizacao,observacoes,foto_path,foto_url,created_at,updated_at&order=created_at.desc");
    let photoError = null;
    const photoPaths = records.map(record => record.foto_path).filter(Boolean);
    try {
      const photoUrls = await createSignedPhotoUrls(photoPaths);
      records = records.map(record => ({
        ...record,
        foto_src:record.foto_url || photoUrls.get(record.foto_path) || null
      }));
    } catch (error) {
      photoError = error;
      records = records.map(record => ({ ...record, foto_src:record.foto_url || null }));
    }
    recordsLoading = false;
    renderFilters();
    applyFilters();
    renderLocalImport();
    showSyncMessage(photoError
      ? `Acervo sincronizado, mas não foi possível carregar as fotos enviadas. ${photoError.message}`
      : "");
  } catch (error) {
    recordsLoading = false;
    applyFilters();
    showSyncMessage(`Não foi possível sincronizar o acervo. ${error.message}`, "error");
  }
}

function renderLocalImport() {
  const panel = document.getElementById("local-import");
  if (!panel) return;
  if (!pendingLocalRecords.length || localImportDismissed) {
    panel.innerHTML = "";
    return;
  }
  const duplicateNote = records.length
    ? " Se já houver chapinhas iguais na conta, a importação poderá criar duplicatas."
    : "";
  panel.innerHTML = `
    <div class="alert success">
      Encontramos ${pendingLocalRecords.length} ${pendingLocalRecords.length === 1 ? "chapinha salva" : "chapinhas salvas"} neste navegador. Deseja importar para sua conta?${duplicateNote}
      <div class="dialog-actions">
        <button class="button primary" id="import-local-records">Importar para minha conta</button>
        <button class="button quiet" id="dismiss-local-import">Depois</button>
      </div>
    </div>`;
  document.getElementById("import-local-records").onclick = importLocalRecords;
  document.getElementById("dismiss-local-import").onclick = () => {
    localImportDismissed = true;
    panel.innerHTML = "";
  };
}

async function importLocalRecords() {
  const button = document.getElementById("import-local-records");
  if (button) button.disabled = true;
  showSyncMessage("Importando chapinhas locais...");
  try {
    const userId = currentUserId();
    const now = new Date().toISOString();
    const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    const payload = pendingLocalRecords.map(record => ({
      id:uuidPattern.test(String(record.id)) ? record.id : crypto.randomUUID(),
      user_id:userId,
      nome:record.nome,
      fabricante_tinta:record.fabricante_tinta || null,
      codigo_cor:record.codigo_cor || null,
      marca_veiculo:record.marca_veiculo || null,
      modelo_veiculo:record.modelo_veiculo || null,
      ano_veiculo:record.ano_veiculo || "",
      acabamento:record.acabamento || null,
      localizacao:record.localizacao || "",
      observacoes:record.observacoes || "",
      foto_path:record.foto_path || null,
      foto_url:record.foto_url || null,
      created_at:record.created_at || now,
      updated_at:record.updated_at || now
    }));
    pendingLocalRecords = payload;
    localStorage.setItem(localRecordsKey, JSON.stringify(payload));
    await databaseRequest("chapinhas?on_conflict=id", {
      method:"POST",
      headers:{ Prefer:"resolution=merge-duplicates,return=minimal" },
      body:JSON.stringify(payload)
    });
    localStorage.removeItem(localRecordsKey);
    pendingLocalRecords = [];
    await loadRecords();
    showSyncMessage(`${payload.length} ${payload.length === 1 ? "chapinha importada" : "chapinhas importadas"} para sua conta.`, "success");
  } catch (error) {
    showSyncMessage(`Não foi possível importar as chapinhas locais. ${error.message}`, "error");
    renderLocalImport();
  }
}

function renderAuth(message = "", messageType = "error") {
  $app.className = "center-screen auth-background";
  $app.innerHTML = `
    <main class="auth-card">
      <div class="brand-mark">C</div>
      <p class="eyebrow">SEU CATÁLOGO PESSOAL</p>
      <h1>${mode === "login" ? "Bem-vindo de volta" : "Crie sua conta"}</h1>
      <p>${mode === "login" ? "Guarde as informações das suas chapinhas em um só lugar." : "Organize suas chapinhas e consulte seu acervo a qualquer momento."}</p>
      ${message ? `<p class="alert ${messageType}">${esc(message)}</p>` : ""}
      <form id="auth-form" class="form-stack">
        ${mode === "signup" ? `<label>Nome completo<input id="full-name" type="text" required autocomplete="name"></label><label>Data de nascimento<input id="birth-date" type="date" required autocomplete="bday"></label><label class="privacy-ack"><input id="privacy-ack" type="checkbox" required><span>Li e estou ciente da <a href="privacy.html" target="_blank" rel="noopener noreferrer">Política de Privacidade</a>.</span></label>` : ""}
        <label>E-mail<input id="email" type="email" required autocomplete="email"></label>
        <label>Senha<input id="password" type="password" required minlength="6" autocomplete="${mode === "login" ? "current-password" : "new-password"}"></label>
        ${mode === "signup" ? `<label>Confirmar senha<input id="confirm-password" type="password" required minlength="6" autocomplete="new-password"></label>` : ""}
        <button class="button primary full-width" type="submit">${mode === "login" ? "Entrar" : "Cadastrar"}</button>
      </form>
      <p class="auth-switch">${mode === "login" ? "Ainda não tem uma conta?" : "Já tem uma conta?"} <button class="text-button" id="switch-auth">${mode === "login" ? "Cadastre-se" : "Entrar"}</button></p>
      <p class="privacy-login-link"><a href="privacy.html" target="_blank" rel="noopener noreferrer">Política de Privacidade</a></p>
    </main>`;
  document.getElementById("switch-auth").onclick = () => { mode = mode === "login" ? "signup" : "login"; renderAuth(); };
  document.getElementById("auth-form").onsubmit = async event => {
    event.preventDefault();
    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value;
    const fullName = mode === "signup" ? document.getElementById("full-name").value.trim() : "";
    const birthDate = mode === "signup" ? document.getElementById("birth-date").value : "";
    try {
      let data;
      if (mode === "signup") {
        if (password !== document.getElementById("confirm-password").value) {
          renderAuth("As senhas não correspondem.");
          return;
        }
        if (!isAdult(birthDate)) {
          renderAuth("O cadastro está disponível somente para pessoas com 18 anos ou mais.");
          return;
        }
        data = await auth("signup", { email, password, data: { full_name: fullName, birth_date:birthDate } });
      } else {
        data = await auth("token?grant_type=password", { email, password });
      }
      if (data.access_token) {
        session = data;
        localStorage.setItem(sessionKey, JSON.stringify(session));
        renderApp();
      } else if (mode === "signup") {
        mode = "login";
        renderAuth("Cadastro realizado. Verifique seu e-mail para confirmar a conta.", "success");
      } else {
        renderAuth("Não foi possível iniciar sua sessão.");
      }
    } catch (error) {
      renderAuth(error.message);
    }
  };
}

function recordCard(record) {
  const title = record.nome || "Chapinha sem nome";
  const vehicle = [record.marca_veiculo, record.modelo_veiculo, record.ano_veiculo].filter(Boolean).join(" ");
  const photoUrl = record.foto_src || record.foto_url;
  return `
    <article class="sample-card">
      <div class="sample-image ${photoUrl ? "has-photo" : ""}">
        ${photoUrl ? `<img src="${esc(photoUrl)}" alt="${esc(title)}">` : `<div class="swatch"></div>`}
        ${record.acabamento ? `<span class="finish-tag">${esc(record.acabamento)}</span>` : ""}
      </div>
      <div class="sample-info">
        ${record.fabricante_tinta ? `<p class="sample-maker">${esc(record.fabricante_tinta)}</p>` : ""}
        <div class="sample-title-row"><h2>${esc(title)}</h2>${record.codigo_cor ? `<span class="color-code">${esc(record.codigo_cor)}</span>` : ""}</div>
        ${vehicle ? `<p class="vehicle-line">${esc(vehicle)}</p>` : ""}
        ${record.observacoes ? `<p class="notes-line">${esc(record.observacoes)}</p>` : ""}
        <div class="card-actions">
          <button class="text-button" data-edit="${esc(record.id)}">Editar</button>
          <button class="text-button danger-text" data-delete="${esc(record.id)}">Excluir</button>
        </div>
      </div>
    </article>`;
}

function renderApp() {
  if (!isAdult(session?.user?.user_metadata?.birth_date)) {
    renderProfileSettings("Para usar o acervo, informe uma data de nascimento que confirme que você tem 18 anos ou mais.", "error");
    return;
  }
  clearProfilePhotoPreview();
  $app.className = "app-shell";
  $app.innerHTML = `
    <header class="topbar">
      <button type="button" class="wordmark brand-home" id="brand-home" aria-label="Voltar ao acervo"><span class="brand-mark small-mark">C</span><span>Acervo.</span></button>
      <div class="account-actions">${renderAccountMenu()}</div>
    </header>
    <main class="content">
      <div class="intro-row">
        <div><p class="eyebrow">MINHA COLEÇÃO</p><h1>Meu Acervo</h1><p class="subheading">Todas as suas amostras de tinta em um só lugar.</p></div>
        <button class="button primary add-button" id="add-record"><span>＋</span> Adicionar chapinha</button>
      </div>
      <div class="toolbar">
        <div class="searchbox"><span class="search-icon">⌕</span><input id="search" placeholder="Buscar por nome, fabricante, código ou modelo..."></div>
        <button class="button outline filter-button" id="toggle-filter">▾ Filtros</button>
      </div>
      <div id="sync-status" class="page-alert"></div>
      <div id="local-import" class="page-alert"></div>
      <div id="filter-panel"></div>
      <div class="collection-meta"><span id="record-count"></span><span>Ordenado por mais recente</span></div>
      <div id="cards" class="card-grid"></div>
    </main>
    <footer class="footer-note">Meu Acervo de Chapinhas</footer>`;
  bindAccountMenu();
  document.getElementById("add-record").onclick = () => openRecord();
  document.getElementById("toggle-filter").onclick = () => { filterOpen = !filterOpen; renderFilters(); applyFilters(); };
  document.getElementById("search").oninput = applyFilters;
  renderFilters();
  applyFilters();
  loadRecords();
}

function renderAccountMenu() {
  return `
    <details class="profile-menu">
      <summary class="button outline profile-trigger">Perfil <span aria-hidden="true">▾</span></summary>
      <div class="profile-dropdown">
        <button type="button" id="open-profile-settings">Configurações</button>
        <a href="privacy.html" target="_blank" rel="noopener noreferrer">Privacidade e LGPD</a>
        <button type="button" id="logout">Sair</button>
      </div>
    </details>`;
}

function bindAccountMenu() {
  document.getElementById("brand-home").onclick = renderApp;
  document.getElementById("open-profile-settings").onclick = () => renderProfileSettings();
  document.getElementById("logout").onclick = () => {
    clearProfilePhotoPreview();
    session = null;
    localStorage.removeItem(sessionKey);
    renderAuth();
  };
}

async function exportUserData() {
  const button = document.getElementById("download-user-data");
  const message = document.getElementById("privacy-message");
  button.disabled = true;
  message.textContent = "Preparando seus dados...";
  message.className = "privacy-message";
  try {
    const user = session.user;
    const metadata = user.user_metadata || {};
    const chapinhas = await databaseRequest("chapinhas?select=id,user_id,nome,fabricante_tinta,codigo_cor,marca_veiculo,modelo_veiculo,ano_veiculo,acabamento,localizacao,observacoes,foto_path,foto_url,created_at,updated_at&order=created_at.desc");
    const photoPaths = [
      ...chapinhas.map(record => record.foto_path).filter(Boolean),
      metadata.avatar_path
    ].filter(Boolean);
    const signedUrls = await createSignedPhotoUrls(photoPaths);
    const data = {
      exportado_em: new Date().toISOString(),
      conta: {
        email:user.email || "",
        nome_completo:metadata.full_name || "",
        nome_usuario:metadata.username || "",
        telefone:metadata.phone || "",
        data_nascimento:metadata.birth_date || "",
        foto_perfil_caminho:metadata.avatar_path || "",
        foto_perfil_url_temporaria:metadata.avatar_path ? signedUrls.get(metadata.avatar_path) || null : null
      },
      chapinhas:chapinhas.map(record => ({
        ...record,
        foto_url_temporaria:record.foto_path ? signedUrls.get(record.foto_path) || null : null
      })),
      registros_pendentes_neste_navegador:pendingLocalRecords
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type:"application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `meus-dados-lgpd-${new Date().toISOString().slice(0,10)}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    message.textContent = "Arquivo preparado. Os links temporários para fotos expiram em uma hora.";
    message.className = "privacy-message success";
  } catch (error) {
    message.textContent = `Não foi possível exportar seus dados. ${error.message}`;
    message.className = "privacy-message error";
  } finally {
    button.disabled = false;
  }
}

async function renderProfileSettings(message = "", messageType = "success") {
  clearProfilePhotoPreview();
  const user = session?.user || {};
  const metadata = user.user_metadata || {};
  const deletionSubject = encodeURIComponent("Solicitação LGPD - exclusão de dados");
  const deletionBody = encodeURIComponent(`Olá, ${user.email || ""}.\n\nSolicito a exclusão dos meus dados e da minha conta no Meu Acervo de Chapinhas, conforme a LGPD.\n\nE-mail da conta: ${user.email || ""}`);
  const deletionMailto = `mailto:Fizzcado@gmail.com?subject=${deletionSubject}&body=${deletionBody}`;
  let avatarUrl = "";
  if (metadata.avatar_path) {
    try {
      const signedUrls = await createSignedPhotoUrls([metadata.avatar_path]);
      avatarUrl = signedUrls.get(metadata.avatar_path) || "";
    } catch (error) {
      message = message
        ? `${message} Não foi possível carregar a foto de perfil. ${error.message}`
        : `Não foi possível carregar a foto de perfil. ${error.message}`;
      messageType = "error";
    }
  }
  const displayName = metadata.username || metadata.full_name || user.email || "P";
  const avatarContent = avatarUrl
    ? `<img src="${esc(avatarUrl)}" alt="Foto de perfil">`
    : esc(displayName.charAt(0).toLocaleUpperCase("pt-BR"));
  $app.className = "app-shell";
  $app.innerHTML = `
    <header class="topbar">
      <button type="button" class="wordmark brand-home" id="brand-home" aria-label="Voltar ao acervo"><span class="brand-mark small-mark">C</span><span>Acervo.</span></button>
      <div class="account-actions">${renderAccountMenu()}</div>
    </header>
    <main class="content profile-page">
      <button class="text-button profile-back" id="back-to-library">← Voltar ao acervo</button>
      <div class="profile-page-heading">
        <p class="eyebrow">SUA CONTA</p>
        <h1>Configurações</h1>
        <p class="subheading">Mantenha suas informações de perfil atualizadas.</p>
      </div>
      <section class="profile-card">
        <div class="profile-card-heading">
          <div class="profile-avatar-area">
            <div class="profile-avatar">${avatarContent}</div>
            <label class="profile-photo-button" for="profile-photo-file">${metadata.avatar_path ? "Alterar foto" : "Adicionar foto"}
              <input id="profile-photo-file" class="profile-photo-file" type="file" accept="image/jpeg,image/png,image/webp,image/gif">
            </label>
            <span class="profile-photo-hint">JPG, PNG, WebP ou GIF · até 10 MB</span>
          </div>
          <div><h2>Informações pessoais</h2><p>Esses dados ajudam a personalizar sua conta.</p></div>
        </div>
        ${message ? `<p class="alert ${messageType}" id="profile-message">${esc(message)}</p>` : ""}
        <form id="profile-form" class="profile-form">
          <label class="profile-field-wide">E-mail<input type="email" value="${esc(user.email || "")}" readonly><span class="profile-field-note">O e-mail da conta não pode ser alterado aqui.</span></label>
          <label>Nome de usuário<input name="username" type="text" value="${esc(metadata.username || metadata.full_name || "")}" autocomplete="nickname" required></label>
          <label>Telefone<input name="phone" type="tel" value="${esc(metadata.phone || "")}" autocomplete="tel" placeholder="(00) 00000-0000"></label>
          <label class="profile-field-wide">Data de nascimento<input name="birth_date" type="date" value="${esc(metadata.birth_date || "")}" autocomplete="bday" required></label>
          <div class="profile-form-actions"><button class="button primary" type="submit">Salvar alterações</button></div>
        </form>
      </section>
      <section class="privacy-rights-card">
        <p class="eyebrow">SEUS DIREITOS</p>
        <h2>Privacidade e seus dados</h2>
        <p>Baixe uma cópia dos dados da sua conta ou solicite a exclusão pelo contato de privacidade.</p>
        <div class="privacy-actions">
          <button type="button" class="button outline" id="download-user-data">Baixar meus dados</button>
          <a class="button outline" href="${deletionMailto}">Solicitar exclusão por e-mail</a>
          <a class="privacy-policy-link" href="privacy.html" target="_blank" rel="noopener noreferrer">Ler Política de Privacidade</a>
          <button type="button" class="button quiet" id="clear-local-data">Limpar dados deste navegador e sair</button>
        </div>
        <p id="privacy-message" class="privacy-message" aria-live="polite">Limpar os dados deste navegador não apaga o acervo sincronizado no Supabase.</p>
      </section>
    </main>
    <footer class="footer-note">Meu Acervo de Chapinhas</footer>`;
  bindAccountMenu();
  document.getElementById("download-user-data").onclick = () => exportUserData();
  document.getElementById("clear-local-data").onclick = () => {
    if (!confirm("Isso removerá a sessão e os registros pendentes deste navegador, mas não apagará seu acervo sincronizado. Continuar?")) return;
    clearProfilePhotoPreview();
    localStorage.removeItem(sessionKey);
    localStorage.removeItem(localRecordsKey);
    pendingLocalRecords = [];
    session = null;
    renderAuth("Os dados locais foram removidos. O acervo sincronizado continua na sua conta.", "success");
  };
  document.getElementById("back-to-library").onclick = renderApp;
  const profilePhotoInput = document.getElementById("profile-photo-file");
  const profileAvatar = document.querySelector(".profile-avatar");
  profilePhotoInput.onchange = () => {
    const file = profilePhotoInput.files[0];
    if (!file) return;
    clearProfilePhotoPreview();
    profilePhotoPreviewUrl = URL.createObjectURL(file);
    profileAvatar.innerHTML = `<img src="${esc(profilePhotoPreviewUrl)}" alt="Pré-visualização da foto de perfil">`;
  };
  document.getElementById("profile-form").onsubmit = async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const submitButton = form.querySelector('button[type="submit"]');
    submitButton.disabled = true;
    let uploadedAvatarPath = null;
    let avatarSaved = false;
    const previousAvatarPath = session.user?.user_metadata?.avatar_path || "";
    try {
      const values = Object.fromEntries(new FormData(form).entries());
      const birthDate = String(values.birth_date || "");
      if (!isAdult(birthDate)) throw new Error("O acervo está disponível somente para pessoas com 18 anos ou mais.");
      const photoFile = profilePhotoInput.files[0];
      if (photoFile) uploadedAvatarPath = await uploadPhoto(photoFile, currentUserId(), "profile");
      const userMetadata = {
        ...(session.user?.user_metadata || {}),
        username:String(values.username || "").trim(),
        phone:String(values.phone || "").trim(),
        birth_date:String(values.birth_date || ""),
        avatar_path:uploadedAvatarPath || previousAvatarPath || null
      };
      const updatedUser = await updateAuthProfile(userMetadata);
      if (!updatedUser?.id) throw new Error("O Supabase não confirmou a atualização do perfil.");
      avatarSaved = true;
      session.user = updatedUser;
      localStorage.setItem(sessionKey, JSON.stringify(session));
      clearProfilePhotoPreview();
      let saveMessage = "Suas informações foram salvas.";
      let saveMessageType = "success";
      if (uploadedAvatarPath && previousAvatarPath && previousAvatarPath !== uploadedAvatarPath) {
        try {
          await deletePhoto(previousAvatarPath);
        } catch (error) {
          saveMessage = `Perfil salvo, mas a foto anterior não pôde ser removida. ${error.message}`;
          saveMessageType = "error";
        }
      }
      renderProfileSettings(saveMessage, saveMessageType);
    } catch (error) {
      if (uploadedAvatarPath && !avatarSaved) {
        let errorMessage = error.message;
        try {
          await deletePhoto(uploadedAvatarPath);
        } catch (cleanupError) {
          errorMessage += ` A foto enviada também não pôde ser removida. ${cleanupError.message}`;
        }
        error.message = errorMessage;
      }
      const messageBox = document.getElementById("profile-message");
      if (messageBox) {
        messageBox.className = "alert error";
        messageBox.textContent = error.message;
      } else {
        form.insertAdjacentHTML("beforebegin", `<p class="alert error" id="profile-message">${esc(error.message)}</p>`);
      }
      submitButton.disabled = false;
    }
  };
}

function unique(field) {
  return [...new Set(records.map(record => record[field]).filter(Boolean))].sort((a,b) => String(a).localeCompare(String(b),"pt-BR"));
}

function renderFilters() {
  const panel = document.getElementById("filter-panel");
  if (!filterOpen) { panel.innerHTML = ""; return; }
  panel.innerHTML = `
    <div class="filter-panel">
      <label>Marca<select id="brand-filter"><option value="">Todas</option>${unique("marca_veiculo").map(v => `<option>${esc(v)}</option>`).join("")}</select></label>
      <label>Fabricante<select id="paint-filter"><option value="">Todos</option>${unique("fabricante_tinta").map(v => `<option>${esc(v)}</option>`).join("")}</select></label>
      <label>Tipo de Tinta<select id="finish-filter"><option value="">Todos</option>${unique("acabamento").map(v => `<option>${esc(v)}</option>`).join("")}</select></label>
      <button class="button quiet clear-filters" id="clear-filters">Limpar filtros</button>
    </div>`;
  document.getElementById("brand-filter").onchange = applyFilters;
  document.getElementById("paint-filter").onchange = applyFilters;
  document.getElementById("finish-filter").onchange = applyFilters;
  document.getElementById("clear-filters").onclick = () => { document.getElementById("brand-filter").value=""; document.getElementById("paint-filter").value=""; document.getElementById("finish-filter").value=""; applyFilters(); };
}

function applyFilters() {
  const search = (document.getElementById("search")?.value || "").toLowerCase();
  const brand = document.getElementById("brand-filter")?.value || "";
  const paint = document.getElementById("paint-filter")?.value || "";
  const finish = document.getElementById("finish-filter")?.value || "";
  const filtered = records.filter(record => {
    const haystack = [record.nome,record.fabricante_tinta,record.codigo_cor,record.marca_veiculo,record.modelo_veiculo,record.ano_veiculo,record.observacoes].join(" ").toLowerCase();
    return (!search || haystack.includes(search)) && (!brand || record.marca_veiculo === brand) && (!paint || record.fabricante_tinta === paint) && (!finish || record.acabamento === finish);
  });
  document.getElementById("record-count").textContent = recordsLoading
    ? "Sincronizando..."
    : `${filtered.length} ${filtered.length === 1 ? "chapinha" : "chapinhas"}`;
  const cards = document.getElementById("cards");
  cards.innerHTML = recordsLoading
    ? `<div class="empty-state wide-field"><p>Carregando seu acervo...</p></div>`
    : filtered.length
      ? filtered.map(recordCard).join("")
      : `<div class="empty-state wide-field"><h2>Nenhuma chapinha encontrada</h2><p>Adicione uma nova amostra ou ajuste os filtros da busca.</p><button class="button primary" id="empty-add">Adicionar chapinha</button></div>`;
  cards.querySelectorAll("[data-edit]").forEach(button => button.onclick = () => openRecord(records.find(r => String(r.id) === button.dataset.edit)));
  cards.querySelectorAll("[data-delete]").forEach(button => button.onclick = () => deleteRecord(button.dataset.delete));
  document.getElementById("empty-add")?.addEventListener("click", () => openRecord());
}

function openRecord(record = null) {
  editing = record;
  const r = record || {nome:"",fabricante_tinta:"",codigo_cor:"",marca_veiculo:"",modelo_veiculo:"",ano_veiculo:"",acabamento:"",observacoes:"",foto_url:""};
  const currentPhoto = r.foto_src || r.foto_url || "";
  const selectedPaint = paintBrands.find(value => value.toLocaleLowerCase("pt-BR") === (r.fabricante_tinta || "").toLocaleLowerCase("pt-BR"));
  const paintOptions = [...paintBrands, ...(r.fabricante_tinta && !selectedPaint ? [r.fabricante_tinta] : [])];
  const paintTypes = ["Poliester","Pu","Duco","Sintetico","Ultrabase"];
  const typeOptions = [...paintTypes, ...(r.acabamento && !paintTypes.includes(r.acabamento) ? [r.acabamento] : [])];
  const carBrandOptions = [...carBrands, ...(r.marca_veiculo && !carBrands.includes(r.marca_veiculo) ? [r.marca_veiculo] : [])];
  const backdrop = document.createElement("div");
  backdrop.className = "modal-backdrop";
  backdrop.innerHTML = `
    <section class="record-dialog" role="dialog" aria-modal="true">
      <div class="dialog-heading"><div><p class="eyebrow">CHAPINHA</p><h2>${record ? "Editar chapinha" : "Nova chapinha"}</h2></div><button class="close-button" id="close-dialog">×</button></div>
      <form class="record-form" id="record-form">
        <div class="form-grid">
          <label class="wide-field">Nome da cor<input name="nome" required value="${esc(r.nome)}"></label>
          <label>Fabricante da tinta<input name="fabricante_tinta" value="${esc(selectedPaint || r.fabricante_tinta || "")}" list="paint-brand-options" placeholder="Digite ou selecione um fabricante" autocomplete="off"><datalist id="paint-brand-options">${paintOptions.map(v => `<option value="${esc(v)}"></option>`).join("")}</datalist></label>
          <label>Código da cor<input name="codigo_cor" value="${esc(r.codigo_cor)}"></label>
          <label>Marca do veículo<input name="marca_veiculo" value="${esc(r.marca_veiculo)}" list="car-brand-options" placeholder="Digite ou selecione uma marca" autocomplete="off"><datalist id="car-brand-options">${carBrandOptions.map(v => `<option value="${esc(v)}"></option>`).join("")}</datalist></label>
          <label>Modelo do veículo<input name="modelo_veiculo" value="${esc(r.modelo_veiculo)}"></label>
          <label>Ano do veículo<input name="ano_veiculo" value="${esc(r.ano_veiculo)}"></label>
          <label>Tipo de Tinta<input name="acabamento" value="${esc(r.acabamento)}" list="paint-type-options" placeholder="Digite ou selecione um tipo" autocomplete="off"><datalist id="paint-type-options">${typeOptions.map(v => `<option value="${esc(v)}"></option>`).join("")}</datalist></label>
          <label class="wide-field">Observações<textarea name="observacoes" rows="3">${esc(r.observacoes)}</textarea></label>
          <div class="wide-field photo-field">
            <p class="photo-heading">Foto da chapinha</p>
            <div class="photo-upload-layout${currentPhoto ? " has-photo" : ""}" id="photo-upload-layout">
              <label class="photo-dropzone" for="photo-file">
                <span class="photo-upload-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><path d="M4 7.5h3l1.5-2h7l1.5 2h3A1.5 1.5 0 0 1 21.5 9v9a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 18V9A1.5 1.5 0 0 1 4 7.5Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><circle cx="12" cy="13" r="3.25" stroke="currentColor" stroke-width="1.6"/></svg></span>
                <span class="photo-upload-title">Adicione uma foto</span>
                <span class="photo-upload-hint">JPG, PNG, WebP ou GIF · até 10 MB</span>
                <span class="button outline photo-select-button">Escolher imagem</span>
                <input id="photo-file" class="photo-file-input" name="foto_file" type="file" accept="image/jpeg,image/png,image/webp,image/gif">
              </label>
              <div class="photo-preview" id="photo-preview">${currentPhoto ? `<img src="${esc(currentPhoto)}" alt="Pré-visualização da foto">` : ""}</div>
            </div>
          </div>
        </div>
        <div id="record-error"></div>
        <div class="dialog-actions"><button type="button" class="button outline" id="cancel-record">Cancelar</button><button type="submit" class="button primary">${record ? "Salvar alterações" : "Adicionar chapinha"}</button></div>
      </form>
    </section>`;
  document.body.appendChild(backdrop);
  let previewObjectUrl = null;
  const form = document.getElementById("record-form");
  const photoInput = document.getElementById("photo-file");
  const preview = document.getElementById("photo-preview");
  const photoUploadLayout = document.getElementById("photo-upload-layout");
  const close = () => {
    if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
    backdrop.remove();
  };
  photoInput.onchange = () => {
    if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
    previewObjectUrl = null;
    const file = photoInput.files[0];
    if (file) {
      previewObjectUrl = URL.createObjectURL(file);
      preview.innerHTML = `<img src="${esc(previewObjectUrl)}" alt="Pré-visualização da foto">`;
    } else {
      preview.innerHTML = currentPhoto
        ? `<img src="${esc(currentPhoto)}" alt="Pré-visualização da foto">`
        : "";
    }
    photoUploadLayout.classList.toggle("has-photo", Boolean(file || currentPhoto));
  };
  backdrop.onclick = event => { if (event.target === backdrop) close(); };
  document.getElementById("close-dialog").onclick = close;
  document.getElementById("cancel-record").onclick = close;
  form.onsubmit = async event => {
    event.preventDefault();
    const form = event.target;
    const submitButton = form.querySelector('button[type="submit"]');
    const errorBox = document.getElementById("record-error");
    submitButton.disabled = true;
    errorBox.innerHTML = "";
    let uploadedPhotoPath = null;
    let savedConfirmed = false;
    try {
      const values = Object.fromEntries(new FormData(form).entries());
      const userId = currentUserId();
      const photoFile = photoInput.files[0];
      let uploadedPhotoUrl = null;
      if (photoFile) {
        uploadedPhotoPath = await uploadPhoto(photoFile, userId);
        const signedUrls = await createSignedPhotoUrls([uploadedPhotoPath]);
        uploadedPhotoUrl = signedUrls.get(uploadedPhotoPath);
      }
      const payload = {
        user_id:userId,
        nome:values.nome.trim(),
        fabricante_tinta:values.fabricante_tinta || null,
        codigo_cor:values.codigo_cor || null,
        marca_veiculo:values.marca_veiculo || null,
        modelo_veiculo:values.modelo_veiculo || null,
        ano_veiculo:values.ano_veiculo || "",
        acabamento:values.acabamento || null,
        localizacao:record?.localizacao || "",
        observacoes:values.observacoes || "",
        foto_path:uploadedPhotoPath || record?.foto_path || null,
        foto_url:uploadedPhotoPath ? null : record?.foto_url || null
      };
      const saved = record
        ? await databaseRequest(`chapinhas?id=eq.${encodeURIComponent(record.id)}&user_id=eq.${encodeURIComponent(userId)}`, {
          method:"PATCH",
          headers:{ Prefer:"return=representation" },
          body:JSON.stringify(payload)
        })
        : await databaseRequest("chapinhas", {
          method:"POST",
          headers:{ Prefer:"return=representation" },
          body:JSON.stringify(payload)
        });
      if (!Array.isArray(saved) || !saved[0]) {
        throw new Error("O banco não confirmou a gravação da chapinha.");
      }
      savedConfirmed = true;
      const savedRecord = {
        ...saved[0],
        foto_src:uploadedPhotoUrl || (saved[0].foto_path === record?.foto_path ? record?.foto_src : null) || saved[0].foto_url || null
      };
      if (record) records = records.map(item => item.id === record.id ? savedRecord : item);
      else records.unshift(savedRecord);
      let photoCleanupWarning = "";
      if (record?.foto_path && record.foto_path !== savedRecord.foto_path) {
        try {
          await deletePhoto(record.foto_path);
        } catch (error) {
          photoCleanupWarning = `A chapinha foi salva, mas a foto anterior não pôde ser removida do armazenamento. ${error.message}`;
        }
      }
      close();
      renderFilters();
      applyFilters();
      if (photoCleanupWarning) showSyncMessage(photoCleanupWarning, "error");
    } catch (error) {
      let message = error.message;
      if (uploadedPhotoPath && !savedConfirmed) {
        try {
          await deletePhoto(uploadedPhotoPath);
        } catch (cleanupError) {
          message += ` A foto enviada também não pôde ser removida do armazenamento. ${cleanupError.message}`;
        }
      }
      errorBox.innerHTML = `<p class="alert error">${esc(message)}</p>`;
      submitButton.disabled = false;
    }
  };
}

async function deleteRecord(id) {
  if (!confirm("Deseja excluir esta chapinha?")) return;
  try {
    const userId = currentUserId();
    const record = records.find(item => String(item.id) === String(id));
    const deleted = await databaseRequest(`chapinhas?id=eq.${encodeURIComponent(id)}&user_id=eq.${encodeURIComponent(userId)}`, {
      method:"DELETE",
      headers:{ Prefer:"return=representation" }
    });
    if (!Array.isArray(deleted) || !deleted.length) {
      throw new Error("O banco não encontrou a chapinha para excluir.");
    }
    records = records.filter(record => String(record.id) !== String(id));
    renderFilters();
    applyFilters();
    if (record?.foto_path) {
      try {
        await deletePhoto(record.foto_path);
      } catch (error) {
        showSyncMessage(`A chapinha foi excluída, mas a foto não pôde ser removida do armazenamento. ${error.message}`, "error");
      }
    }
  } catch (error) {
    showSyncMessage(`Não foi possível excluir a chapinha. ${error.message}`, "error");
  }
}

if (session) renderApp();
else renderAuth();
