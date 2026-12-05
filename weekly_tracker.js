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
const format = new Intl.NumberFormat("pt-BR");
const byId = id => document.getElementById(id);
const travelerNames = {
    anemo: "Anemo", cryo: "Cryo", dendro: "Dendro",
    electro: "Electro", geo: "Geo", hydro: "Hydro"
};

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
    image.addEventListener("error", () => { image.hidden = true; }, { once: true });
    image.src = `https://genshindb.com/icons/${encodeURIComponent(name)}.png`;
    return image;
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
        const members = Object.create(null);
        for (const [id, talents] of Object.entries(preset.members)) {
            if (!/^(?:\d+|viajante-[a-z]+)$/.test(id) || !talents || typeof talents !== "object"
                || Array.isArray(talents) || Object.keys(talents).length !== 3
                || !Object.entries(talents).every(([skill, level]) =>
                    skill.length > 0 && Number.isInteger(level) && level >= 1 && level <= 10
                )) {
                throw new Error("Níveis de talento inválidos no preset.");
            }
            members[id] = Object.assign(Object.create(null), talents);
        }
        return { id: preset.id, name, members };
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
        return { version: 2, traveler: "10000005", values, bossNames: Object.create(null), presets: [], activePreset: "" };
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
    return { version: 2, traveler: data.traveler, values, bossNames, presets, activePreset };
}

function emptyStock() {
    return {
        version: 2, traveler: "10000005", values: Object.create(null),
        bossNames: Object.create(null), presets: [], activePreset: ""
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
    } catch {
        showStatus("Não foi possível salvar neste navegador. Exporte um backup.", true);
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
    const response = await fetch(`dados/${name}.json`);
    if (!response.ok) throw new Error(`Falha ao carregar ${name}.`);
    return response.json();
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

function aggregateTargets(characters, costs, traveler, members) {
    const roster = new Map(characters.filter(({id}) =>
        travelerMatches(id, traveler) && (!members || Object.hasOwn(members, rosterKey(id)))
    ).map(character => [character.id, character]));
    const targets = new Map();
    for (const cost of costs) {
        if (!roster.has(cost.personagemId)) continue;
        const levels = members?.[rosterKey(cost.personagemId)];
        if (levels && cost.nivelAlvo <= (levels[cost.nomeTalento] ?? 1)) continue;
        if (!targets.has(cost.materialId)) {
            targets.set(cost.materialId, { total: 0, byCharacter: new Map() });
        }
        const target = targets.get(cost.materialId);
        target.total += cost.quantidade;
        const current = target.byCharacter.get(cost.personagemId) ?? 0;
        target.byCharacter.set(cost.personagemId, current + cost.quantidade);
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
    const [bosses, materials, characters, costs] = await Promise.all(
        ["chefes-semanais", "materiais", "personagens", "custos-de-talento"].map(loadCatalog)
    );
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
    const talentsByCharacter = new Map();
    for (const {personagemId, nomeTalento} of costs) {
        const key = rosterKey(personagemId);
        if (!talentsByCharacter.has(key)) talentsByCharacter.set(key, new Set());
        talentsByCharacter.get(key).add(nomeTalento);
    }
    let editingPreset = "";
    let draft;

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
            const name = character ? characterLabel(character) : id;
            const group = element("article", "preset-member");
            const portrait = element("div", "preset-portrait");
            if (character?.icone) portrait.append(icon(character.icone));

            const content = element("div", "preset-member-content");
            content.append(element("h3", "", name));
            const talents = element("fieldset", "preset-talents");
            talents.append(element("legend", "", "Talentos"));
            for (const talent of talentsByCharacter.get(id) ?? Object.keys(levels)) {
                const label = element("label", "", talent);
                const select = element("select");
                for (let level = 1; level <= 10; level++) {
                    const option = element("option", "", level);
                    option.value = String(level);
                    select.append(option);
                }
                select.value = String(levels[talent] ?? 1);
                select.addEventListener("change", () => { levels[talent] = Number(select.value); });
                label.prepend(select);
                talents.append(label);
            }
            const remove = element("button", "", "Remover personagem");
            remove.type = "button";
            remove.addEventListener("click", () => {
                delete draft[id];
                renderPresetMembers();
                presetCharacter.focus();
            });
            content.append(talents, remove);
            group.append(portrait, content);
            presetMembers.append(group);
        }
    }

    function openPreset(preset) {
        editingPreset = preset?.id ?? "";
        byId("delete-preset").hidden = !editingPreset;
        draft = Object.fromEntries(Object.entries(preset?.members ?? {}).map(([id, levels]) =>
            [id, Object.assign(Object.create(null), levels)]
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
        const preset = state.presets.find(item => item.id === editingPreset);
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
    byId("preset-form").addEventListener("submit", event => {
        event.preventDefault();
        const name = presetName.value.trim();
        if (!name || !Object.keys(draft).length) {
            presetStatus.textContent = "Informe um nome e adicione pelo menos um personagem.";
            return;
        }
        const id = editingPreset || nextPresetId(state.presets);
        const updated = { id, name, members: draft };
        state.presets = editingPreset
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
        const ordered = [...cards.values()].map(entry => {
            const total = entry.drops.reduce((sum, {id}) => sum + (state.values[id] ?? 0), 0);
            const target = entry.drops.reduce((sum, {id}) => sum + (plan.targets.get(id)?.total ?? 0), 0);
            const hidden = (filter.value !== "" && filter.value !== String(entry.option.value))
                || (Boolean(state.activePreset) && !target);
            return { ...entry, total, target, hidden, reachedTarget: total >= target };
        }).sort((a, b) => Number(a.reachedTarget) - Number(b.reachedTarget)
            || a.total - b.total || a.name.localeCompare(b.name, "pt-BR"));
        let place = 0;
        ordered.forEach(({card, count, total, target, drops, counts, hidden, reachedTarget}, index) => {
            card.hidden = hidden;
            card.classList.toggle("target-reached", reachedTarget);
            count.textContent = `${format.format(total)} / ${format.format(target)}`;
            counts.forEach((amount, i) => {
                amount.textContent = format.format(state.values[drops[i].id] ?? 0);
            });
            if (!hidden && !reachedTarget) place++;
            card.dataset.place = !hidden && !reachedTarget && place <= 3 ? place : "";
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

    function renderPresetRoster(preset) {
        const list = byId("preset-roster");
        byId("preset-summary").textContent = preset?.name ?? "Todos os personagens";
        list.hidden = !preset;
        const members = preset ? [...plan.roster.values()] : [];
        members.sort((a, b) => characterLabel(a).localeCompare(characterLabel(b), "pt-BR"));
        list.replaceChildren(...members.map(character => {
            const key = rosterKey(character.id);
            const levels = preset.members[key];
            const item = element("li", "preset-roster-member");
            const name = element("span", "preset-roster-name", characterLabel(character));
            const stats = element("span", "preset-roster-levels");
            for (const talent of talentsByCharacter.get(key) ?? Object.keys(levels)) {
                const level = levels[talent] ?? 1;
                const badge = element("span", "preset-roster-level");
                badge.title = `${talent} · nível ${level}`;
                badge.append(element("span", "visually-hidden", `${talent}, nível `),
                    document.createTextNode(String(level)));
                stats.append(badge);
            }
            item.append(icon(character.icone), name, stats);
            return item;
        }));
    }

    function refreshTargets() {
        const preset = state.presets.find(item => item.id === state.activePreset);
        plan = aggregateTargets(characters, costs, state.traveler, preset?.members);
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
}

start().catch(error => {
    const hint = location.protocol === "file:" ? " Abra a página por um servidor HTTP local." : "";
    showStatus(`Não foi possível carregar o catálogo.${hint}`, true);
    console.error(error);
});
