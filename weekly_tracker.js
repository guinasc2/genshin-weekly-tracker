const legacyMaterials = new Map(Object.entries({
    "Dvalin": [ 113003, 113004, 113005 ],
    "Boreas": [ 113006, 113007, 113008 ],
    "Childe": [ 113013, 113014, 113015 ],
    "Azhdaha": [ 113017, 113018, 113019 ],
    "Signora": [ 113025, 113026, 113027 ],
    "Shogun": [ 113032, 113033, 113034 ],
    "Scaramouche": [ 113041, 113042, 113043 ],
    "Apep": [ 113046, 113047, 113048 ],
    "Narwhal": [ 113054, 113055, 113056 ],
    "Arlecchino": [ 113060, 113061, 113062 ],
    "Lorde do Fogo (dragão)": [ 113068, 113069, 113070 ],
    "Xadrez": [ 113073, 113074, 113075 ],
    "The Doctor": [ 113081, 113082, 113083 ],
    "Il Dottore": [ 113087, 113088, 113089 ]
}));

const bossNameLimit = 80;
const storageKey = "genshin-weekly-boss-drops-v2";
const legacyKey = "genshin-weekly-boss-drops-v1";
const catalogReviewKey = "genshin-weekly-catalog-review";
const catalogNames = ["chefes-semanais", "materiais", "personagens", "custos-de-talento"];
const format = new Intl.NumberFormat("pt-BR");
const byId = id => document.getElementById(id);
const travelerNames = {
    anemo: "Anemo", cryo: "Cryo", dendro: "Dendro",
    electro: "Electro", geo: "Geo", hydro: "Hydro"
};
const customTalents = ["Normal attack", "Skill", "Ultimate"];
const weeklyTalentCosts = [[7, 1], [8, 1], [9, 2], [10, 2]];

function element(tag, className, content) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (content !== undefined) node.textContent = content;
    return node;
}

function icon(name) {
    const image = element("img");
    image.alt = "";
    image.loading = "lazy";
    const filename = `${encodeURIComponent(name)}.png`;
    const directory = name.startsWith("UI_MonsterIcon_") ? "monster/" : "";
    image.addEventListener("error", () => {
        image.addEventListener("error", () => { image.hidden = true; }, { once: true });
        image.src = `https://genshindb.com/icons/${filename}`;
    }, { once: true });
    image.src = `https://gi.yatta.moe/assets/UI/${directory}${filename}`;
    return image;
}

function characterIcon(character) {
    if (character.icone) return icon(character.icone);
    const placeholder = element("span", "custom-character-icon", "?");
    placeholder.setAttribute("aria-hidden", "true");
    return placeholder;
}

function showStatus(message, error = false) {
    const status = byId("status");
    status.textContent = message;
    status.classList.toggle("error", error);
    if (byId("drop-editor").open) {
        const editorStatus = byId("editor-status");
        editorStatus.textContent = message;
        editorStatus.classList.toggle("error", error);
    }
}

function quantity(value) {
    if (value === "" || value === null) return 0;
    if (!/^\d+$/.test(String(value))) return NaN;
    const number = Number(value);
    return Number.isSafeInteger(number) ? number : NaN;
}

function normalizePresets(presets) {
    if (!Array.isArray(presets)) throw new Error("Formato de presets inválido.");
    const ids = new Set();
    return presets.map(preset => {
        const name = typeof preset?.name === "string" ? preset.name.trim() : "";
        if (!/^\d+$/.test(preset?.id) || typeof preset.id !== "string" || ids.has(preset.id)
            || !name || name.length > 80 || !preset.members || typeof preset.members !== "object"
            || Array.isArray(preset.members) || !Object.keys(preset.members).length) {
            throw new Error("Preset inválido.");
        }
        ids.add(preset.id);
        const customCharacters = Object.create(null);
        const definitions = preset.customCharacters ?? {};
        if (typeof definitions !== "object" || Array.isArray(definitions)) {
            throw new Error("Formato de personagens genéricos inválido.");
        }
        for (const [id, character] of Object.entries(definitions)) {
            const name = typeof character?.nome === "string" ? character.nome.trim() : "";
            if (!/^custom-\d+$/.test(id) || !Object.hasOwn(preset.members, id)
                || !name || name.length > 80 || !Number.isSafeInteger(character.materialId)
                || character.materialId < 1) {
                throw new Error("Personagem genérico inválido.");
            }
            customCharacters[id] = { nome: name, materialId: character.materialId };
        }
        const members = Object.create(null);
        for (const [id, talents] of Object.entries(preset.members)) {
            const custom = Object.hasOwn(customCharacters, id);
            if ((!custom && !/^(?:\d+|viajante-[a-z]+)$/.test(id)) || !talents || typeof talents !== "object"
                || Array.isArray(talents) || Object.keys(talents).length !== 3
                || (custom && !customTalents.every(talent => Object.hasOwn(talents, talent)))
                || !Object.entries(talents).every(([skill, level]) =>
                    skill.length > 0 && Number.isInteger(level) && level >= 1 && level <= 10
                )) {
                throw new Error("Níveis de talento inválidos no preset.");
            }
            members[id] = Object.assign(Object.create(null), talents);
        }
        return { id: preset.id, name, members, customCharacters };
    });
}

function normalizeBackup(data) {
    if (!data || !data.values || typeof data.values !== "object" || Array.isArray(data.values)) {
        throw new Error("Formato de backup não reconhecido.");
    }
    const values = Object.create(null);
    function add(id, value) {
        const amount = quantity(value);
        if (!Number.isSafeInteger(amount)) throw new Error("Quantidade de estoque inválida.");
        if (amount) values[id] = amount;
    }
    if (data.version === 1) {
        for (const [boss, ids] of legacyMaterials) {
            const row = data.values[boss];
            if (!Array.isArray(row) || row.length !== ids.length) {
                throw new Error(`Dados ausentes ou inválidos para ${boss}.`);
            }
            ids.forEach((id, index) => add(id, row[index]));
        }
        return { ...emptyStock(), values };
    }
    if (data.version !== 2 || !["10000005", "10000007"].includes(data.traveler)) {
        throw new Error("Formato de backup não reconhecido.");
    }
    for (const [id, amount] of Object.entries(data.values)) {
        if (!/^\d+$/.test(id)) throw new Error("ID de material inválido.");
        add(id, amount);
    }
    const bossNames = Object.create(null);
    const names = data.bossNames ?? {};
    if (typeof names !== "object" || Array.isArray(names)) {
        throw new Error("Formato de nomes personalizados inválido.");
    }
    for (const [id, name] of Object.entries(names)) {
        if (!/^\d+$/.test(id) || typeof name !== "string" || name.trim().length > bossNameLimit) {
            throw new Error("Nome personalizado inválido.");
        }
        if (name.trim()) bossNames[id] = name.trim();
    }
    const presets = normalizePresets(data.presets ?? []);
    const activePreset = presets.some(preset => preset.id === data.activePreset) ? data.activePreset : "";
    const rankingOrder = data.rankingOrder === "quantity" ? "quantity" : "pending";
    return { version: 2, traveler: data.traveler, values, bossNames, presets, activePreset, rankingOrder };
}

function emptyStock() {
    return {
        version: 2, traveler: "10000005", values: Object.create(null),
        bossNames: Object.create(null), presets: [], activePreset: "", rankingOrder: "pending"
    };
}

function singleStock(state = emptyStock()) {
    return {
        version: 3, activeStock: "1",
        stocks: [{ id: "1", name: "Estoque principal", data: state }]
    };
}

function normalizeStocks(data) {
    if (data?.version !== 3) return singleStock(normalizeBackup(data));
    if (!Array.isArray(data.stocks) || data.stocks.length === 0) {
        throw new Error("O backup não contém estoques válidos.");
    }
    const ids = new Set();
    const stocks = data.stocks.map(stock => {
        const name = typeof stock?.name === "string" ? stock.name.trim() : "";
        if (typeof stock?.id !== "string" || !/^\d+$/.test(stock.id) || ids.has(stock.id)
            || !name || name.length > 80) {
            throw new Error("Estoque inválido no backup.");
        }
        ids.add(stock.id);
        return { id: stock.id, name, data: normalizeBackup(stock.data) };
    });
    return { version: 3, activeStock: ids.has(data.activeStock) ? data.activeStock : stocks[0].id, stocks };
}

function save(state, message = "Estoque salvo neste navegador.") {
    try {
        localStorage.setItem(storageKey, JSON.stringify(state));
        showStatus(message);
        return true;
    } catch {
        showStatus("Não foi possível salvar neste navegador. Exporte um backup.", true);
        return false;
    }
}

function loadStocks() {
    try {
        const current = localStorage.getItem(storageKey);
        if (current) {
            const parsed = JSON.parse(current);
            const stocks = normalizeStocks(parsed);
            if (parsed.version === 3) showStatus("");
            else save(stocks, "Estoque anterior recuperado.");
            return stocks;
        }
        const legacy = localStorage.getItem(legacyKey);
        if (legacy) {
            const stocks = normalizeStocks(JSON.parse(legacy));
            save(stocks, "Estoque do protótipo recuperado.");
            return stocks;
        }
        showStatus("");
    } catch {
        showStatus("Não foi possível recuperar o estoque salvo.", true);
    }
    return singleStock();
}

async function loadCatalog(name) {
    const response = await fetch(`dados/${name}.json`, { cache: "no-cache" });
    if (!response.ok) throw new Error(`Falha ao carregar ${name}.`);
    const bytes = await response.arrayBuffer();
    return { bytes, rows: JSON.parse(new TextDecoder().decode(bytes)) };
}

async function catalogVersion(files, manifest) {
    if (typeof manifest?.versao !== "string" || !/^\d+\.\d+(?:\.\d+)?$/.test(manifest.versao)) return null;
    const hashes = catalogNames.map(name => manifest.arquivos?.[`${name}.json`]);
    if (!hashes.every(hash => /^[a-f0-9]{64}$/.test(hash))) return null;
    const crypto = globalThis.crypto?.subtle;
    if (!crypto) return manifest.versao;

    const matches = await Promise.all(files.map(async ({ bytes }, index) => {
        const digest = new Uint8Array(await crypto.digest("SHA-256", bytes));
        const hash = Array.from(digest, byte => byte.toString(16).padStart(2, "0")).join("");
        return hash === hashes[index];
    }));
    return matches.every(Boolean) ? manifest.versao : null;
}

function loadCatalogReview() {
    try {
        const data = JSON.parse(localStorage.getItem(catalogReviewKey));
        if (typeof data?.version === "string" && Array.isArray(data.ids)) return data;
    } catch {
        // O catálogo atual passa a ser a primeira referência.
    }
    return null;
}

function rosterKey(id) {
    return String(id).replace(/^1000000[57]-/, "viajante-");
}

function travelerMatches(id, traveler) {
    return !/^1000000[57]-/.test(id) || id.startsWith(`${traveler}-`);
}

function goodKey(name) {
    return name.normalize("NFD").toLowerCase().replace(/[^a-z0-9]/g, "");
}

function readGood(data, materials, characters, traveler) {
    if (data.format !== "GOOD" || ![1, 2, 3].includes(data.version)) {
        throw new Error("Versão do formato GOOD não reconhecida.");
    }
    if (data.materials !== undefined && (!data.materials || typeof data.materials !== "object"
        || Array.isArray(data.materials))) {
        throw new Error("A seção de materiais do GOOD é inválida.");
    }
    if (data.characters !== undefined && !Array.isArray(data.characters)) {
        throw new Error("A seção de personagens do GOOD é inválida.");
    }

    const materialIds = new Map(materials.map(({id, nome}) => [goodKey(nome), id]));
    const values = Object.create(null);
    for (const [key, amount] of Object.entries(data.materials ?? {})) {
        const id = materialIds.get(goodKey(key));
        if (id === undefined) continue;
        if (!Number.isSafeInteger(amount) || amount < 0) {
            throw new Error(`Quantidade inválida no GOOD para ${key}.`);
        }
        values[id] = amount;
    }

    const roster = new Map();
    for (const character of characters) {
        if (!travelerMatches(character.id, traveler)) continue;
        const id = rosterKey(character.id);
        const key = id.startsWith("viajante-") ? `traveler${id.slice("viajante-".length)}` : goodKey(character.nome);
        roster.set(key, character);
    }
    const members = Object.create(null);
    let skipped = 0;
    for (const character of data.characters ?? []) {
        if (typeof character?.key !== "string") throw new Error("Personagem GOOD sem chave válida.");
        const known = roster.get(goodKey(character.key));
        if (!known?.talentosGood) {
            skipped++;
            continue;
        }
        const levels = Object.create(null);
        for (const [slot, talent] of Object.entries(known.talentosGood)) {
            const level = character.talent?.[slot];
            if (!Number.isInteger(level) || level < 1 || level > 10) {
                throw new Error(`Nível de talento inválido no GOOD para ${character.key}.`);
            }
            levels[talent] = level;
        }
        members[rosterKey(known.id)] = levels;
    }
    return { values, members, skipped };
}

function nextPresetId(presets) {
    let next = presets.length + 1;
    while (presets.some(preset => preset.id === String(next))) next++;
    return String(next);
}

function aggregateTargets(characters, costs, traveler, preset, previousPreset) {
    const members = preset?.members;
    const startingLevels = (previousPreset ?? preset)?.members;
    const roster = new Map(characters.filter(({id}) =>
        travelerMatches(id, traveler) && (!members || Object.hasOwn(members, rosterKey(id)))
    ).map(character => [character.id, character]));
    const targets = new Map();
    function addTarget(materialId, characterId, amount) {
        if (!targets.has(materialId)) {
            targets.set(materialId, { total: 0, byCharacter: new Map() });
        }
        const target = targets.get(materialId);
        target.total += amount;
        const current = target.byCharacter.get(characterId) ?? 0;
        target.byCharacter.set(characterId, current + amount);
    }
    function includesCost(id, talent, level) {
        const current = startingLevels?.[id]?.[talent];
        // A cobrança usa só talentos com um nível de partida já salvo.
        if (previousPreset && current === undefined) return false;
        const target = previousPreset ? members?.[id]?.[talent] : 10;
        return level > (current ?? 1) && level <= target;
    }
    for (const cost of costs) {
        if (!roster.has(cost.personagemId)) continue;
        if (!includesCost(rosterKey(cost.personagemId), cost.nomeTalento, cost.nivelAlvo)) continue;
        addTarget(cost.materialId, cost.personagemId, cost.quantidade);
    }
    for (const [id, character] of Object.entries(preset?.customCharacters ?? {})) {
        roster.set(id, { id, ...character });
        for (const talent of customTalents) {
            for (const [level, amount] of weeklyTalentCosts) {
                if (includesCost(id, talent, level)) addTarget(character.materialId, id, amount);
            }
        }
    }
    return { roster, targets };
}

function characterLabel(character) {
    const variant = travelerNames[String(character.id).split("-")[1]];
    return variant ? `Viajante (${variant})` : character.nome;
}

function createStockInput(material, onStockInput) {
    const input = element("input", "stock");
    input.type = "text";
    input.inputMode = "numeric";
    input.autocomplete = "off";
    input.setAttribute("aria-label", `Estoque de ${material.nome}`);
    input.setAttribute("aria-describedby", "inventory-note");
    input.placeholder = "0";
    input.addEventListener("input", () => onStockInput(material.id, input));
    return input;
}

function createMaterialRow(material, onStockInput) {
    const row = element("tr");
    const name = element("th");
    name.scope = "row";
    const title = element("div", "material-name");
    title.append(icon(material.icone), element("span", "", material.nome));
    const details = element("details", "material-details");
    const summary = element("summary");
    const users = element("ul");
    details.append(summary, users);
    name.append(title, details);

    const stockCell = element("td");
    const input = createStockInput(material, onStockInput);
    stockCell.append(input);
    const target = element("td");
    const missing = element("td", "missing");
    row.append(name, stockCell, target, missing);
    return { row, input, target, missing, summary, users, details };
}

function createMaterialTable(boss) {
    const table = element("table", "material-table");
    table.setAttribute("aria-label", `Materiais de ${boss.nome}`);
    const headings = table.createTHead().insertRow();
    for (const label of ["Material", "Estoque", "Meta", "Faltam"]) {
        const cell = element("th", "", label);
        cell.scope = "col";
        headings.append(cell);
    }
    const body = table.createTBody();
    return { table, body };
}

function downloadBackup(state) {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = element("a");
    link.href = url;
    link.download = `backup-drops-genshin-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function start() {
    const [files, manifest] = await Promise.all([
        Promise.all(catalogNames.map(loadCatalog)),
        loadCatalog("versao").catch(() => null),
    ]);
    const [bosses, materials, characters, costs] = files.map(file => file.rows);
    const version = await catalogVersion(files, manifest?.rows).catch(() => null);
    const inventory = loadStocks();
    const currentStock = () => inventory.stocks.find(stock => stock.id === inventory.activeStock);
    let state = currentStock().data;
    const persist = message => save(inventory, message);
    const stockFilter = byId("stock-filter");
    const stockDialog = byId("stock-dialog");
    const stockName = byId("stock-name");
    const stockFormStatus = byId("stock-form-status");
    const deleteStockButton = byId("delete-stock");
    const deleteStockDialog = byId("delete-stock-dialog");
    const deleteStockTarget = byId("delete-stock-target");
    let renamingStock = false;

    function syncStockFilter() {
        stockFilter.replaceChildren(...inventory.stocks.map(stock => {
            const option = element("option", "", stock.name);
            option.value = stock.id;
            return option;
        }));
        stockFilter.value = inventory.activeStock;
        deleteStockButton.disabled = inventory.stocks.length < 2;
    }

    function selectStock(id) {
        inventory.activeStock = id;
        state = currentStock().data;
        syncStockFilter();
        populateStock();
    }

    function openStockDialog(rename) {
        renamingStock = rename;
        byId("stock-dialog-title").textContent = rename ? "Renomear estoque" : "Novo estoque";
        stockName.value = rename ? currentStock().name : "";
        stockFormStatus.hidden = true;
        stockDialog.showModal();
        stockName.focus();
        if (rename) stockName.select();
    }

    function addStock(name, data) {
        let next = inventory.stocks.length + 1;
        while (inventory.stocks.some(stock => stock.id === String(next))) next++;
        const id = String(next);
        inventory.stocks.push({ id, name, data });
        return id;
    }

    byId("new-stock").addEventListener("click", () => openStockDialog(false));
    byId("rename-stock").addEventListener("click", () => openStockDialog(true));
    byId("cancel-stock").addEventListener("click", () => stockDialog.close());
    deleteStockButton.addEventListener("click", () => {
        const options = inventory.stocks.filter(stock => stock.id !== inventory.activeStock).map(stock => {
            const option = element("option", "", stock.name);
            option.value = stock.id;
            return option;
        });
        if (!options.length) return;
        const placeholder = element("option", "", "Selecione um estoque");
        placeholder.value = "";
        deleteStockTarget.replaceChildren(placeholder, ...options);
        deleteStockTarget.value = "";
        deleteStockDialog.showModal();
        deleteStockTarget.focus();
    });
    byId("cancel-delete-stock").addEventListener("click", () => deleteStockDialog.close());
    byId("delete-stock-form").addEventListener("submit", event => {
        event.preventDefault();
        const id = deleteStockTarget.value;
        if (id === inventory.activeStock || !inventory.stocks.some(stock => stock.id === id)) return;

        inventory.stocks = inventory.stocks.filter(stock => stock.id !== id);
        syncStockFilter();
        persist("Estoque e seus presets excluídos.");
        deleteStockDialog.close();
        stockFilter.focus();
    });
    stockFilter.addEventListener("change", () => {
        selectStock(stockFilter.value);
        persist("Estoque selecionado.");
    });
    byId("stock-form").addEventListener("submit", event => {
        event.preventDefault();
        const name = stockName.value.trim();
        if (!name) {
            stockFormStatus.textContent = "Informe o nome do estoque.";
            stockFormStatus.hidden = false;
            stockName.focus();
            return;
        }
        if (renamingStock) {
            currentStock().name = name;
            syncStockFilter();
            persist("Estoque renomeado.");
        } else {
            selectStock(addStock(name, emptyStock()));
            persist("Estoque criado.");
        }
        stockDialog.close();
        stockFilter.focus();
    });

    let plan;
    const rows = new Map(materials.map(material => [material.id, []]));
    const cards = new Map();
    const filter = byId("boss-filter");
    const traveler = byId("traveler");
    const bossList = byId("bosses");
    const rankingOrder = byId("ranking-order");

    const entryList = byId("entries");
    const editor = byId("drop-editor");
    let editorRows = new Map();
    let editorTrigger;
    let activeBossId;
    const nameButton = byId("edit-boss-name");
    const nameForm = byId("boss-name-form");
    const nameInput = byId("boss-name-input");

    const presetFilter = byId("preset-filter");
    const presetDialog = byId("preset-editor");
    const presetName = byId("preset-name");
    const presetCharacter = byId("preset-character");
    const presetMembers = byId("preset-members");
    const characterPreview = byId("preset-character-preview");
    const presetStatus = byId("preset-status");
    const materialsById = new Map(materials.map(material => [material.id, material]));
    const customMaterials = [...materials].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    const talentsByCharacter = new Map();
    for (const {personagemId, nomeTalento} of costs) {
        const key = rosterKey(personagemId);
        if (!talentsByCharacter.has(key)) talentsByCharacter.set(key, new Set());
        talentsByCharacter.get(key).add(nomeTalento);
    }
    let originalPreset;
    let editingStock;
    let draft;
    let customCharacters;

    function syncPresetFilter() {
        const all = element("option", "", "Todos os personagens");
        all.value = "";
        const options = state.presets.map(preset => {
            const option = element("option", "", preset.name);
            option.value = preset.id;
            return option;
        });
        presetFilter.replaceChildren(all, ...options);
        presetFilter.value = state.activePreset;
        byId("edit-preset").disabled = !state.activePreset;
    }

    function presetRoster() {
        return new Map(characters.filter(({id}) => travelerMatches(id, state.traveler))
            .map(character => [rosterKey(character.id), character]));
    }

    function availablePresetMembers(roster) {
        return [...roster].filter(([id]) => talentsByCharacter.has(id) && !Object.hasOwn(draft, id))
            .sort(([, a], [, b]) => characterLabel(a).localeCompare(characterLabel(b), "pt-BR"));
    }

    function addPresetMember(id) {
        draft[id] = Object.assign(Object.create(null),
            Object.fromEntries([...talentsByCharacter.get(id)].map(talent => [talent, 1])));
    }

    function renderCustomCharacterFields(content, character) {
        const nameLabel = element("label", "custom-character-field", "Nome do personagem");
        const name = element("input");
        name.type = "text";
        name.required = true;
        name.maxLength = 80;
        name.pattern = ".*\\S.*";
        name.value = character.nome;
        name.addEventListener("input", () => { character.nome = name.value.trim(); });
        nameLabel.append(name);

        const materialLabel = element("label", "custom-character-field", "Material semanal");
        const material = element("select");
        material.required = true;
        const placeholder = element("option", "", "Selecione um material");
        placeholder.value = "";
        material.append(placeholder);
        for (const {id, nome} of customMaterials) {
            const option = element("option", "", nome);
            option.value = id;
            material.append(option);
        }
        if (character.materialId && !customMaterials.some(({id}) => id === character.materialId)) {
            const option = element("option", "", "Material indisponível no catálogo (" + character.materialId + ")");
            option.value = character.materialId;
            material.append(option);
        }
        material.value = String(character.materialId || "");
        material.addEventListener("change", () => { character.materialId = Number(material.value); });
        materialLabel.append(material);
        content.append(nameLabel, materialLabel);
    }

    function renderPresetMembers() {
        const roster = presetRoster();
        const available = availablePresetMembers(roster);
        const placeholder = element("option", "", "Selecione um personagem");
        placeholder.value = "";
        const options = available.map(([id, character]) => {
            const option = element("option", "", characterLabel(character));
            option.value = id;
            return option;
        });
        presetCharacter.replaceChildren(placeholder, ...options);
        presetCharacter.value = "";
        characterPreview.hidden = true;
        characterPreview.replaceChildren();
        byId("add-preset-character").disabled = true;
        byId("add-all-preset-characters").disabled = available.length === 0;
        presetMembers.replaceChildren();

        for (const [id, levels] of Object.entries(draft)) {
            const character = roster.get(id);
            const custom = customCharacters[id];
            const name = custom ? "Personagem genérico" : character ? characterLabel(character) : id;
            const group = element("article", "preset-member");
            const portrait = element("div", "preset-portrait");
            if (custom || character) portrait.append(characterIcon(custom ?? character));

            const content = element("div", "preset-member-content");
            content.append(element("h3", "", name));
            if (custom) renderCustomCharacterFields(content, custom);
            const talents = element("fieldset", "preset-talents");
            talents.append(element("legend", "", "Talentos"));
            const talentNames = custom ? customTalents : talentsByCharacter.get(id) ?? Object.keys(levels);
            const fixedLevels = custom && !Object.hasOwn(originalPreset?.customCharacters ?? {}, id);
            for (const talent of talentNames) {
                const label = element("label", "", talent);
                const select = element("select");
                select.disabled = Boolean(fixedLevels);
                for (let level = 1; level <= (fixedLevels ? 1 : 10); level++) {
                    const option = element("option", "", level);
                    option.value = String(level);
                    select.append(option);
                }
                select.value = String(levels[talent] ?? 1);
                if (!fixedLevels) select.addEventListener("change", () => { levels[talent] = Number(select.value); });
                label.prepend(select);
                talents.append(label);
            }
            const remove = element("button", "", "Remover personagem");
            remove.type = "button";
            remove.addEventListener("click", () => {
                delete draft[id];
                delete customCharacters[id];
                renderPresetMembers();
                presetCharacter.focus();
            });
            content.append(talents, remove);
            group.append(portrait, content);
            presetMembers.append(group);
        }
    }

    function openPreset(preset) {
        originalPreset = preset;
        editingStock = state;
        byId("delete-preset").hidden = !preset;
        draft = Object.fromEntries(Object.entries(preset?.members ?? {}).map(([id, levels]) =>
            [id, Object.assign(Object.create(null), levels)]
        ));
        customCharacters = Object.fromEntries(Object.entries(preset?.customCharacters ?? {}).map(([id, character]) =>
            [id, { ...character }]
        ));
        presetName.value = preset?.name ?? "";
        presetStatus.textContent = "";
        renderPresetMembers();
        presetDialog.showModal();
        presetName.focus();
    }

    byId("new-preset").addEventListener("click", () => openPreset());
    byId("edit-preset").addEventListener("click", () => {
        openPreset(state.presets.find(preset => preset.id === state.activePreset));
    });
    byId("cancel-preset").addEventListener("click", () => presetDialog.close());
    byId("delete-preset").addEventListener("click", () => {
        const preset = state === editingStock && state.presets.find(item => item === originalPreset);
        if (!preset || !window.confirm(`Excluir o preset “${preset.name}”?`)) return;

        state.presets = state.presets.filter(item => item.id !== preset.id);
        if (state.activePreset === preset.id) state.activePreset = "";
        syncPresetFilter();
        refreshTargets();
        persist("Preset excluído.");
        presetDialog.close();
        presetFilter.focus();
    });
    presetCharacter.addEventListener("change", () => {
        const selected = characters.find(({id}) =>
            travelerMatches(id, state.traveler) && rosterKey(id) === presetCharacter.value
        );
        characterPreview.replaceChildren(...(selected?.icone ? [icon(selected.icone)] : []));
        characterPreview.hidden = !selected?.icone;
        byId("add-preset-character").disabled = !selected;
    });
    byId("add-preset-character").addEventListener("click", () => {
        const id = presetCharacter.value;
        if (!talentsByCharacter.has(id) || Object.hasOwn(draft, id)) return;
        addPresetMember(id);
        presetStatus.textContent = "";
        renderPresetMembers();
        presetMembers.lastElementChild?.querySelector("select")?.focus();
    });
    byId("add-all-preset-characters").addEventListener("click", () => {
        const available = availablePresetMembers(presetRoster());
        for (const [id] of available) addPresetMember(id);
        renderPresetMembers();
        presetStatus.textContent = available.length === 1
            ? "1 personagem adicionado."
            : `${format.format(available.length)} personagens adicionados.`;
        presetCharacter.focus();
    });
    byId("add-custom-character").addEventListener("click", () => {
        let next = Object.keys(customCharacters).length + 1;
        const savedCharacters = originalPreset?.customCharacters ?? {};
        while (Object.hasOwn(customCharacters, "custom-" + next)
            || Object.hasOwn(savedCharacters, "custom-" + next)) next++;
        const id = "custom-" + next;
        customCharacters[id] = { nome: "", materialId: 0 };
        draft[id] = Object.fromEntries(customTalents.map(talent => [talent, 1]));
        presetStatus.textContent = "";
        renderPresetMembers();
        presetMembers.lastElementChild?.querySelector("input")?.focus();
    });
    byId("preset-form").addEventListener("submit", event => {
        event.preventDefault();
        if (state !== editingStock || (originalPreset && !state.presets.includes(originalPreset))) {
            presetStatus.textContent = "O estoque ou preset em edição mudou. Feche o modal e abra o preset novamente.";
            return;
        }
        const name = presetName.value.trim();
        if (!name || !Object.keys(draft).length) {
            presetStatus.textContent = "Informe um nome e adicione pelo menos um personagem.";
            return;
        }
        const id = originalPreset?.id ?? nextPresetId(state.presets);
        const updated = { id, name, members: draft, customCharacters };
        state.presets = originalPreset
            ? state.presets.map(preset => preset.id === id ? updated : preset)
            : [...state.presets, updated];
        state.activePreset = id;
        syncPresetFilter();
        refreshTargets();
        persist("Preset salvo neste navegador.");
        presetDialog.close();
        presetFilter.focus();
    });
    presetFilter.addEventListener("change", () => {
        state.activePreset = presetFilter.value;
        byId("edit-preset").disabled = !state.activePreset;
        refreshTargets();
        persist("Filtro do ranking salvo.");
    });

    function refreshBossNames() {
        for (const [id, boss] of cards) {
            boss.name = state.bossNames[id] ?? boss.originalName;
            boss.entryName.textContent = boss.name;
            boss.rankName.textContent = boss.name;
            boss.option.textContent = boss.name;
        }
        const current = cards.get(activeBossId);
        if (current) {
            nameButton.textContent = current.name;
            nameButton.setAttribute("aria-label", `Editar nome de ${current.name}`);
            byId("editor-materials").firstElementChild?.setAttribute("aria-label", `Materiais de ${current.name}`);
        }
    }

    function closeNameForm() {
        nameForm.hidden = true;
        nameButton.focus();
    }

    nameButton.addEventListener("click", () => {
        nameForm.hidden = false;
        nameInput.value = state.bossNames[activeBossId] ?? cards.get(activeBossId).originalName;
        nameInput.focus();
        nameInput.select();
    });
    byId("cancel-boss-name").addEventListener("click", closeNameForm);
    nameForm.addEventListener("submit", event => {
        event.preventDefault();
        const name = nameInput.value.trim();
        if (name && name !== cards.get(activeBossId).originalName) state.bossNames[activeBossId] = name;
        else delete state.bossNames[activeBossId];
        refreshBossNames();
        rankBosses();
        closeNameForm();
        persist("Nome do chefe salvo neste navegador.");
    });

    function rankBosses() {
        const pendingFirst = state.rankingOrder === "pending";
        const ordered = [...cards.values()].map(entry => {
            const total = entry.drops.reduce((sum, {id}) => sum + (state.values[id] ?? 0), 0);
            const target = entry.drops.reduce((sum, {id}) => sum + (plan.targets.get(id)?.total ?? 0), 0);
            const hidden = (filter.value !== "" && filter.value !== String(entry.option.value))
                || (Boolean(state.activePreset) && !target);
            return { ...entry, total, target, hidden, reachedTarget: total >= target };
        }).sort((a, b) => (pendingFirst ? Number(a.reachedTarget) - Number(b.reachedTarget) : 0)
            || a.total - b.total || a.name.localeCompare(b.name, "pt-BR"));
        let place = 0;
        ordered.forEach(({card, count, total, target, drops, counts, hidden, reachedTarget}, index) => {
            card.hidden = hidden;
            card.classList.toggle("target-reached", reachedTarget);
            count.textContent = `${format.format(total)} / ${format.format(target)}`;
            counts.forEach((amount, i) => {
                amount.textContent = format.format(state.values[drops[i].id] ?? 0);
            });
            const ranked = !hidden && (!pendingFirst || !reachedTarget);
            if (ranked) place++;
            card.dataset.place = ranked && place <= 3 ? place : "";
            const current = bossList.children[index];
            if (current !== card) bossList.insertBefore(card, current ?? null);
        });
        const empty = byId("ranking-empty");
        empty.hidden = ordered.some(entry => !entry.hidden);
        empty.textContent = plan.targets.size === 0
            ? "Nenhum drop semanal é necessário para este preset."
            : "Nenhum chefe corresponde aos filtros selecionados.";
    }

    function refreshMissing() {
        let total = 0;
        for (const id of rows.keys()) {
            const needed = plan.targets.get(id)?.total ?? 0;
            const missing = Math.max(0, needed - (state.values[id] ?? 0));
            total += missing;
            const entry = editorRows.get(id);
            if (entry) {
                entry.missing.textContent = format.format(missing);
                entry.missing.classList.toggle("complete", missing === 0);
            }
        }
        byId("missing-total").textContent = format.format(total);
        rankBosses();
    }

    function updateStock(id, input) {
        const amount = quantity(input.value);
        if (!Number.isSafeInteger(amount)) {
            input.setAttribute("aria-invalid", "true");
            showStatus("Informe um número inteiro não negativo. O último saldo válido foi mantido.", true);
            return;
        }
        input.removeAttribute("aria-invalid");
        if (amount) state.values[id] = amount;
        else delete state.values[id];
        for (const field of [...rows.get(id), editorRows.get(id)?.input]) {
            if (!field || field === input) continue;
            field.value = amount || "";
            field.removeAttribute("aria-invalid");
        }
        refreshMissing();
        persist();
    }

    const upgradeDialog = byId("talent-upgrade");
    const reviewUpgrade = byId("review-talent-upgrade");
    const confirmationDialog = byId("talent-confirmation");
    const confirmUpgrade = byId("confirm-talent-upgrade");
    const presetRosterList = byId("preset-roster");
    let talentUpgrade;

    function openTalentUpgrade(preset, character, talentNames) {
        const key = rosterKey(character.id);
        const levels = Object.fromEntries(talentNames.map(talent => [talent, preset.members[key][talent] ?? 1]));
        const nextLevels = { ...levels };
        talentUpgrade = { stock: state, traveler: state.traveler, preset, key, levels, nextLevels };
        byId("talent-character-name").textContent = characterLabel(character);
        byId("talent-character-portrait").replaceChildren(characterIcon(character));
        reviewUpgrade.disabled = true;
        byId("talent-upgrade-levels").replaceChildren(...talentNames.map(talent => {
            const level = levels[talent];
            const row = element("li");
            const amount = element("output", "", level);
            amount.setAttribute("aria-label", `Nível de ${talent}`);
            const controls = element("div", "talent-level-actions");
            const decrease = element("button", "", "−");
            decrease.type = "button";
            decrease.setAttribute("aria-label", `Diminuir nível planejado de ${talent}`);
            decrease.hidden = true;
            const increase = element("button", "", "+");
            increase.type = "button";
            increase.setAttribute("aria-label", `Aumentar nível de ${talent}`);
            increase.disabled = level >= 10;

            function updateLevel(change) {
                const nextLevel = nextLevels[talent] + change;
                if (nextLevel < level || nextLevel > 10) return;
                nextLevels[talent] = nextLevel;
                const pending = nextLevel > level;
                amount.textContent = pending ? `${level} → ${nextLevel}` : String(level);
                reviewUpgrade.disabled = !talentNames.some(name => nextLevels[name] > levels[name]);

                const focused = document.activeElement;
                decrease.hidden = !pending;
                increase.disabled = nextLevel === 10;
                if (!pending && focused === decrease) increase.focus();
                if (increase.disabled && focused === increase) decrease.focus();
            }
            decrease.addEventListener("click", () => updateLevel(-1));
            increase.addEventListener("click", () => updateLevel(1));
            controls.append(decrease, increase);
            row.append(element("span", "", talent), amount, controls);
            return row;
        }));
        upgradeDialog.showModal();
    }

    function renderTalentConfirmation() {
        const { stock, traveler, preset, key, levels, nextLevels } = talentUpgrade;
        const custom = preset.customCharacters?.[key];
        const { targets } = aggregateTargets(characters, costs, traveler, {
            members: { [key]: nextLevels },
            customCharacters: custom ? { [key]: custom } : undefined,
        }, { members: { [key]: levels } });
        const spending = [...targets].map(([id, { total }]) => {
            const material = materialsById.get(id);
            return {
                id, total, remaining: (stock.values[id] ?? 0) - total,
                name: material?.nome ?? `Material ${id}`, image: material?.icone,
            };
        }).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
        byId("talent-confirmation-levels").replaceChildren(...Object.keys(levels)
            .filter(talent => levels[talent] < nextLevels[talent])
            .map(talent => element("li", "", `${talent} · ${levels[talent]} → ${nextLevels[talent]}`)));
        byId("talent-confirmation-drops").replaceChildren(...(spending.length ? spending.map(item => {
            const shortage = item.remaining < 0 ? ` (faltam ${format.format(-item.remaining)})` : "";
            const drop = element("li", shortage ? "talent-confirmation-drop stock-shortage" : "talent-confirmation-drop");
            if (item.image) drop.append(icon(item.image));
            drop.append(element("span", "", `${format.format(item.total)} × ${item.name}${shortage}`));
            return drop;
        }) : [element("li", "", "0 drops necessários")]));

        const current = state === stock && state.traveler === traveler
            && state.activePreset === preset.id && state.presets.includes(preset);
        const status = byId("talent-confirmation-status");
        status.hidden = current;
        status.textContent = current ? "" : "O estoque ou preset mudou. Abra o personagem novamente.";
        confirmUpgrade.disabled = !current || spending.some(item => item.remaining < 0);
        return spending;
    }

    byId("cancel-talent-upgrade").addEventListener("click", () => upgradeDialog.close());
    reviewUpgrade.addEventListener("click", () => {
        renderTalentConfirmation();
        confirmationDialog.showModal();
    });
    byId("back-to-talent-upgrade").addEventListener("click", () => confirmationDialog.close());
    confirmUpgrade.addEventListener("click", () => {
        if (!confirmationDialog.open) return;
        const spending = renderTalentConfirmation();
        if (confirmUpgrade.disabled) return;

        const { preset, key, nextLevels } = talentUpgrade;
        for (const { id, remaining } of spending) {
            if (remaining) state.values[id] = remaining;
            else delete state.values[id];
        }
        state.presets = state.presets.map(item => item === preset
            ? { ...preset, members: { ...preset.members, [key]: nextLevels } }
            : item);
        confirmationDialog.close();
        upgradeDialog.close();
        populateStock();
        persist(spending.length ? "Talentos atualizados e drops descontados." : "Talentos atualizados.");
        presetRosterList.querySelector(`[data-character-id="${key}"]`)?.focus();
    });

    function renderPresetRoster(preset) {
        byId("preset-summary").textContent = preset?.name ?? "Todos os personagens";
        presetRosterList.hidden = !preset;
        const members = preset ? [...plan.roster.values()] : [];
        members.sort((a, b) => characterLabel(a).localeCompare(characterLabel(b), "pt-BR"));
        presetRosterList.replaceChildren(...members.map(character => {
            const key = rosterKey(character.id);
            const levels = preset.members[key];
            const item = element("li", "preset-roster-member");
            const name = element("button", "preset-roster-name", characterLabel(character));
            name.type = "button";
            name.dataset.characterId = key;
            name.setAttribute("aria-haspopup", "dialog");
            const stats = element("span", "preset-roster-levels");
            const talentNames = Object.hasOwn(preset.customCharacters ?? {}, key)
                ? customTalents : talentsByCharacter.get(key) ?? Object.keys(levels);
            name.addEventListener("click", () => openTalentUpgrade(preset, character, [...talentNames]));
            for (const talent of talentNames) {
                const level = levels[talent] ?? 1;
                const badge = element("span", "preset-roster-level");
                badge.title = `${talent} · nível ${level}`;
                badge.append(element("span", "visually-hidden", `${talent}, nível `),
                    document.createTextNode(String(level)));
                stats.append(badge);
            }
            item.append(characterIcon(character), name, stats);
            return item;
        }));
    }

    function refreshTargets() {
        const preset = state.presets.find(item => item.id === state.activePreset);
        plan = aggregateTargets(characters, costs, state.traveler, preset);
        renderPresetRoster(preset);
        byId("character-count").textContent = format.format(plan.roster.size);
        const total = [...plan.targets.values()].reduce((sum, target) => sum + target.total, 0);
        byId("target-total").textContent = format.format(total);
        refreshEditorTargets();
        refreshMissing();
    }

    function refreshEditorTargets() {
        for (const [id, entry] of editorRows) {
            const target = plan.targets.get(id);
            const users = [...(target?.byCharacter ?? [])].map(([character, amount]) =>
                [characterLabel(plan.roster.get(character)), amount]
            ).sort(([a], [b]) => a.localeCompare(b, "pt-BR"));
            entry.target.textContent = format.format(target?.total ?? 0);
            entry.details.hidden = users.length === 0;
            entry.summary.textContent = users.length === 1 ? "1 personagem" : `${users.length} personagens`;
            entry.users.replaceChildren(...users.map(([name, amount]) =>
                element("li", "", `${name} · ${format.format(amount)}`)
            ));
        }
    }

    function populateStock() {
        traveler.value = state.traveler;
        rankingOrder.value = state.rankingOrder;
        refreshBossNames();
        syncPresetFilter();
        for (const [id, entries] of rows) {
            for (const input of entries) {
                input.value = state.values[id] ?? "";
                input.removeAttribute("aria-invalid");
            }
        }
        refreshTargets();
    }

    function reviewCustomCharacters() {
        if (!version) return;
        const previous = loadCatalogReview();
        const knownIds = new Set(previous?.ids);
        const ids = characters.map(character => String(character.id));
        const releaseAdditions = manifest?.rows.personagensAdicionados;
        // Recupera uma atualização já carregada antes de o navegador registrar a revisão.
        const canRecover = !previous?.releaseChecked && Array.isArray(releaseAdditions);
        const addedIds = previous && previous.version !== version
            ? ids.filter(id => !knownIds.has(id))
            : (canRecover ? releaseAdditions.map(String) : []);
        const currentCharacters = new Map(characters.map(character => [String(character.id), character]));
        const pending = Object.create(null);
        const queue = [];
        for (const stock of inventory.stocks) {
            for (const preset of stock.data.presets) {
                for (const [id, generic] of Object.entries(preset.customCharacters ?? {})) {
                    const key = JSON.stringify([stock.id, preset.id, id, generic.nome, generic.materialId]);
                    const saved = previous?.pending?.[key];
                    const candidates = [...new Set([...(Array.isArray(saved) ? saved : []), ...addedIds])];
                    if (candidates.length) {
                        pending[key] = candidates;
                        queue.push({ stock, presetId: preset.id, id, key });
                    }
                }
            }
        }

        function rememberReview() {
            try {
                localStorage.setItem(catalogReviewKey, JSON.stringify({ version, ids, pending, releaseChecked: true }));
            } catch {
                showStatus("Não foi possível salvar o histórico de revisão do catálogo.", true);
            }
        }
        if (!queue.length) {
            rememberReview();
            return;
        }

        const dialog = byId("catalog-review");
        const replace = byId("replace-custom-character");
        const defer = byId("defer-catalog-review");
        const reviewStatus = byId("catalog-review-status");
        let review;
        let selected;

        function candidatesFor(entry, preset) {
            if (!preset?.customCharacters?.[entry.id]) return [];
            return pending[entry.key].map(id => currentCharacters.get(id)).filter(character =>
                character && travelerMatches(character.id, entry.stock.data.traveler)
                && talentsByCharacter.get(rosterKey(character.id))?.size === 3
                && !Object.hasOwn(preset.members, rosterKey(character.id))
            ).sort((a, b) => characterLabel(a).localeCompare(characterLabel(b), "pt-BR"));
        }

        function showNextReview() {
            while (queue.length) {
                review = queue.shift();
                const preset = review.stock.data.presets.find(item => item.id === review.presetId);
                const options = candidatesFor(review, preset);
                if (!options.length) {
                    delete pending[review.key];
                    continue;
                }
                pending[review.key] = options.map(character => String(character.id));
                const generic = preset.customCharacters[review.id];
                byId("catalog-review-context").textContent = `${review.stock.name} · ${preset.name}`;
                byId("catalog-review-generic-name").textContent = generic.nome;
                byId("catalog-review-generic-portrait").replaceChildren(characterIcon(generic));
                byId("catalog-review-material").textContent = materialsById.get(generic.materialId)?.nome ?? "";
                selected = null;
                replace.disabled = true;
                reviewStatus.hidden = true;
                byId("catalog-review-cards").replaceChildren(...options.map(character => {
                    const card = element("label", "catalog-review-card");
                    const choice = element("input", "visually-hidden");
                    choice.type = "radio";
                    choice.name = "catalog-character";
                    choice.value = String(character.id);
                    choice.addEventListener("change", () => {
                        selected = character;
                        replace.disabled = false;
                    });
                    const portrait = element("span", "preset-portrait");
                    portrait.append(characterIcon(character));
                    card.append(choice, portrait, element("span", "", characterLabel(character)));
                    return card;
                }));
                rememberReview();
                if (dialog.open) defer.focus();
                else dialog.showModal();
                return;
            }
            rememberReview();
            if (dialog.open) dialog.close();
        }

        function finishReview() {
            delete pending[review.key];
            showNextReview();
        }

        defer.addEventListener("click", () => dialog.close());
        byId("dismiss-catalog-review").addEventListener("click", finishReview);
        byId("catalog-review-form").addEventListener("submit", event => {
            event.preventDefault();
            if (!dialog.open || !selected) return;
            const { stock, presetId, id } = review;
            const presets = stock.data.presets;
            const preset = presets.find(item => item.id === presetId);
            if (!candidatesFor(review, preset).includes(selected)) {
                showNextReview();
                return;
            }
            const officialId = rosterKey(selected.id);
            const members = { ...preset.members };
            const customCharacters = { ...preset.customCharacters };
            delete members[id];
            delete customCharacters[id];
            members[officialId] = Object.fromEntries([...talentsByCharacter.get(officialId)].map(talent => [talent, 1]));
            stock.data.presets = presets.map(item => item === preset ? { ...preset, members, customCharacters } : item);
            if (!persist("Personagem substituído com talentos no nível 1.")) {
                stock.data.presets = presets;
                reviewStatus.textContent = "Não foi possível salvar a substituição neste navegador.";
                reviewStatus.hidden = false;
                return;
            }
            if (stock.data === state) refreshTargets();
            finishReview();
        });
        showNextReview();
    }

    function openEditor(boss, drops, trigger) {
        editorTrigger = trigger;
        activeBossId = String(boss.id);
        nameForm.hidden = true;
        const status = byId("editor-status");
        status.textContent = "As alterações são salvas automaticamente.";
        status.classList.remove("error");
        const { table, body } = createMaterialTable(boss);
        editorRows = new Map(drops.map(material => {
            const entry = createMaterialRow(material, updateStock);
            entry.input.value = state.values[material.id] ?? "";
            body.append(entry.row);
            return [material.id, entry];
        }));
        byId("editor-materials").replaceChildren(table);
        refreshBossNames();
        refreshEditorTargets();
        refreshMissing();
        editor.showModal();
        editorRows.values().next().value?.input.focus();
    }

    editor.addEventListener("close", () => {
        editorRows.clear();
        activeBossId = undefined;
        nameForm.hidden = true;
        editorTrigger?.focus();
    });

    for (const boss of bosses) {
        const option = element("option", "", boss.nome);
        option.value = boss.id;
        filter.append(option);
        const drops = materials.filter(item => item.drops.some(drop => drop.chefeId === boss.id));
        const entry = element("div", "entry-row");
        const title = element("div", "boss-name");
        const entryName = element("span");
        title.append(icon(boss.icone), entryName);
        const fields = element("div", "entry-fields");
        entry.append(title, fields);
        entryList.append(entry);

        const card = element("li", "rank-row");
        const button = element("button", "rank-button");
        button.type = "button";
        button.setAttribute("aria-haspopup", "dialog");
        button.addEventListener("click", () => openEditor(boss, drops, button));
        const countsGroup = element("div", "rank-drops");
        const count = element("strong", "rank-total");
        count.title = "Estoque / meta total do chefe";
        const rankName = element("span", "boss-name");
        const rankLabel = element("span");
        rankName.append(icon(boss.icone), rankLabel);
        button.append(rankName, countsGroup, count);
        card.append(button);

        const counts = drops.map(material => {
            const input = createStockInput(material, updateStock);
            input.setAttribute("aria-label", `Estoque de ${material.nome} — ${boss.nome}`);
            const label = element("label", "entry-field");
            label.title = material.nome;
            label.append(icon(material.icone), input);
            fields.append(label);
            rows.get(material.id).push(input);
            const badge = element("span", "rank-drop");
            badge.title = material.nome;
            const amount = element("span");
            badge.append(icon(material.icone), amount);
            countsGroup.append(badge);
            return amount;
        });
        cards.set(String(boss.id), {
            card, count, counts, originalName: boss.nome, drops, entry, entryName, rankName: rankLabel, option
        });
    }
    syncStockFilter();
    populateStock();
    rankingOrder.addEventListener("change", () => {
        state.rankingOrder = rankingOrder.value;
        rankBosses();
        persist("Ordenação do ranking salva.");
    });
    filter.addEventListener("change", () => {
        for (const [id, { entry }] of cards) {
            entry.hidden = filter.value !== "" && filter.value !== id;
        }
        rankBosses();
    });
    traveler.addEventListener("change", () => {
        state.traveler = traveler.value;
        refreshTargets();
        persist("Viajante salvo neste navegador.");
    });
    const backupFile = byId("backup-file");
    byId("export-backup").addEventListener("click", () => {
        downloadBackup(inventory);
        showStatus("Backup exportado.");
    });
    byId("import-backup").addEventListener("click", () => backupFile.click());
    backupFile.addEventListener("change", async () => {
        const file = backupFile.files[0];
        if (!file) return;
        const stock = currentStock();
        try {
            const backup = JSON.parse(await file.text());
            if (backup?.format === "GOOD") {
                const { values, members, skipped } = readGood(backup, materials, characters, stock.data.traveler);
                const materialCount = Object.keys(values).length;
                const characterCount = Object.keys(members).length;
                if (!materialCount && !characterCount) {
                    throw new Error("O GOOD não contém materiais semanais ou personagens reconhecidos.");
                }
                for (const [id, amount] of Object.entries(values)) {
                    if (amount) stock.data.values[id] = amount;
                    else delete stock.data.values[id];
                }
                if (characterCount) {
                    const id = nextPresetId(stock.data.presets);
                    const baseName = "Importação GOOD";
                    let name = baseName;
                    let suffix = 2;
                    while (stock.data.presets.some(preset => preset.name === name)) {
                        name = `${baseName} (${suffix++})`;
                    }
                    stock.data.presets.push({ id, name, members });
                    stock.data.activePreset = id;
                }
                selectStock(stock.id);
                const warning = skipped ? ` Personagens fora do catálogo: ${format.format(skipped)}.` : "";
                persist(`GOOD importado. Materiais atualizados: ${format.format(materialCount)}. Personagens no preset: ${format.format(characterCount)}.${warning}`);
                return;
            }
            if (backup?.version === 3) {
                const imported = normalizeStocks(backup);
                const ids = new Map(imported.stocks.map(item => [item.id, addStock(item.name, item.data)]));
                selectStock(ids.get(imported.activeStock));
            } else {
                stock.data = normalizeBackup(backup);
                selectStock(stock.id);
            }
            persist("Backup importado e salvo neste navegador.");
        } catch (error) {
            showStatus(`Falha ao importar. ${error.message}`, true);
        } finally {
            backupFile.value = "";
        }
    });
    byId("export-backup").disabled = false;
    byId("import-backup").disabled = false;
    byId("dashboard").hidden = false;
    reviewCustomCharacters();
}

start().catch(error => {
    const hint = location.protocol === "file:" ? " Abra a página por um servidor HTTP local." : "";
    showStatus(`Não foi possível carregar o catálogo.${hint}`, true);
    console.error(error);
});
