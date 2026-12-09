/* ============================================================
   Magic 2.0 — конструктор страниц (builder.html)

   Модель страницы — дерево:
     page = { version, gap, prefix, seq, root: { id: 'root', slots: [[узлы]] } }
     узел = { id, type, props, slots?: [[узлы], …] }   — slots только у контейнеров

   Холст рисуется заново из модели после каждого изменения (это дёшево
   и исключает рассинхрон). В режиме редактора каждый узел обёрнут
   в .bld-node, а области для вложения помечены data-drop="id:слот";
   экспорт рисует ту же разметку без обёрток и атрибутов.

   Хранение: черновик — в localStorage, файл проекта — JSON.
   ============================================================ */
(() => {
    'use strict';

    const { list: COMPONENTS, setIcons, esc, icon } = window.MagicBuilderComponents;
    const $ = (sel, root = document) => root.querySelector(sel);
    const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

    const STORAGE_KEY = 'magic-builder:v1';
    const canvas = $('[data-canvas]');
    const canvasWrap = $('.bld-canvas');
    const indicator = $('.bld-indicator');
    const panel = $('[data-panel]');

    setIcons($$('#icon-sprite symbol').map((s) => s.id.replace(/^i-/, '')));

    /* ---------- Модель ---------- */
    const emptyPage = () => ({ version: 1, gap: '24', prefix: 'pg', seq: 0, root: { id: 'root', slots: [[]] } });

    let page = emptyPage();
    let selectedId = null;
    let mode = 'edit';

    const nextId = () => `b${(page.seq += 1)}`;
    const clone = (o) => JSON.parse(JSON.stringify(o));

    function slotCount(node) {
        const spec = COMPONENTS[node.type];
        return spec?.slots ? spec.slots(node.props) : 0;
    }

    /** Подгоняет число областей контейнера под его свойства (напр. колонки сетки) */
    function syncSlots(node) {
        const n = slotCount(node);
        if (!n) { delete node.slots; return; }
        node.slots ??= [];
        while (node.slots.length < n) { node.slots.push([]); }
        if (node.slots.length > n) {
            const extra = node.slots.splice(n).flat();
            node.slots[n - 1].push(...extra);       // содержимое лишних колонок не теряется
        }
    }

    function createNode(type) {
        const node = { id: nextId(), type, props: clone(COMPONENTS[type].props) };
        syncSlots(node);
        return node;
    }

    /** Новые id для копии узла и всех вложенных */
    function reId(node) {
        node.id = nextId();
        node.slots?.forEach((s) => s.forEach(reId));
        return node;
    }

    /** Поиск узла: { node, parent, slot, index } */
    function find(id, node = page.root, parent = null) {
        if (node.id === id) { return { node, parent: null, slot: -1, index: -1 }; }
        for (const [slot, items] of (node.slots || []).entries()) {
            for (const [index, child] of items.entries()) {
                if (child.id === id) { return { node: child, parent: node, slot, index }; }
                const deep = find(id, child, node);
                if (deep) { return deep; }
            }
        }
        return null;
    }

    const contains = (node, id) => node.id === id || (node.slots || []).some((s) => s.some((c) => contains(c, id)));

    function walk(fn, node = page.root, depth = 0) {
        (node.slots || []).forEach((items) => items.forEach((child) => {
            fn(child, depth);
            walk(fn, child, depth + 1);
        }));
    }

    /* ---------- История и сохранение ---------- */
    const history = { past: [], future: [] };
    let lastSaved = '';

    function commit() {
        const snap = JSON.stringify(page);
        if (snap === lastSaved) { return; }
        history.past.push(lastSaved);
        if (history.past.length > 100) { history.past.shift(); }
        history.future = [];
        lastSaved = snap;
        persist();
        syncToolbar();
    }

    function restore(snap) {
        page = JSON.parse(snap);
        lastSaved = snap;
        if (selectedId && !find(selectedId)) { selectedId = null; }
        persist();
        renderAll();
    }

    function undo() {
        if (!history.past.length) { return; }
        history.future.push(lastSaved);
        restore(history.past.pop());
    }

    function redo() {
        if (!history.future.length) { return; }
        history.past.push(lastSaved);
        restore(history.future.pop());
    }

    function persist() {
        try { localStorage.setItem(STORAGE_KEY, lastSaved); } catch { /* приватный режим — без автосохранения */ }
    }

    /* ---------- Рендер ---------- */
    function renderNode(node, edit) {
        const spec = COMPONENTS[node.type];
        if (!spec) { return ''; }
        const ctx = {
            edit,
            uid: (s) => `${page.prefix ? `${page.prefix}-` : ''}${node.id}-${s}`,
            slot: (i) => (edit ? ` data-drop="${node.id}:${i}"` : ''),
        };
        const slots = (node.slots || []).map((items) => items.map((c) => renderNode(c, edit)).join(''));
        const html = spec.render(node.props, ctx, slots);
        if (!edit) { return html; }

        const sel = node.id === selectedId;
        return `<div class="bld-node${sel ? ' is-selected' : ''}${spec.slots ? ' bld-node--container' : ''}" data-id="${node.id}" draggable="true">`
            + `<div class="bld-node__bar" data-bar><span class="bld-node__name">${esc(spec.name)}</span>`
            + '<button type="button" data-act="parent" title="Выбрать родителя">↰</button>'
            + `<button type="button" data-act="up" title="Выше (Alt+↑)">${icon('arrow-up', 14)}</button>`
            + `<button type="button" data-act="down" title="Ниже (Alt+↓)">${icon('arrow-down', 14)}</button>`
            + `<button type="button" data-act="dup" title="Дублировать (Ctrl+D)">${icon('plus', 14)}</button>`
            + `<button type="button" data-act="del" title="Удалить (Delete)">${icon('trash', 14)}</button>`
            + `</div>${html}</div>`;
    }

    const renderPage = (edit) => {
        const body = page.root.slots[0].map((n) => renderNode(n, edit)).join('');
        return `<div class="layout layout--gap-${page.gap}"${edit ? ' data-drop="root:0"' : ''}>${body}</div>`;
    };

    function renderCanvas() {
        canvas.innerHTML = renderPage(mode === 'edit');
        canvas.classList.toggle('is-edit', mode === 'edit');
        if (mode === 'preview') { window.Magic?.init(canvas); }
        $('[data-empty-hint]').hidden = page.root.slots[0].length > 0 || mode !== 'edit';
    }

    function renderAll() {
        renderCanvas();
        renderPanel();
        syncToolbar();
    }

    function syncToolbar() {
        $('[data-cmd="undo"]').disabled = !history.past.length;
        $('[data-cmd="redo"]').disabled = !history.future.length;
    }

    /* ---------- Операции ---------- */
    function insert(node, parentId, slot, index) {
        const { node: parent } = find(parentId);
        const items = parent.slots[slot];
        items.splice(Math.min(index, items.length), 0, node);
    }

    function remove(id) {
        const hit = find(id);
        if (!hit?.parent) { return null; }
        hit.parent.slots[hit.slot].splice(hit.index, 1);
        return hit;
    }

    /** Куда вставить новый блок по клику в палитре: в выбранный контейнер или после выбранного блока */
    function targetForAdd() {
        const hit = selectedId && find(selectedId);
        if (!hit) { return ['root', 0, page.root.slots[0].length]; }
        if (hit.node.slots) { return [hit.node.id, 0, hit.node.slots[0].length]; }
        return [hit.parent.id, hit.slot, hit.index + 1];
    }

    function add(type, where = targetForAdd()) {
        const node = createNode(type);
        insert(node, ...where);
        select(node.id);
        commit();
        renderCanvas();
        canvas.querySelector(`[data-id="${node.id}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }

    function move(id, parentId, slot, index) {
        const hit = find(id);
        if (!hit) { return; }
        // Индекс сдвигается, если узел переносится ниже в пределах той же области
        if (hit.parent.id === parentId && hit.slot === slot && hit.index < index) { index -= 1; }
        remove(id);
        insert(hit.node, parentId, slot, index);
        commit();
        renderCanvas();
    }

    function act(name, id = selectedId) {
        const hit = id && find(id);
        if (!hit?.parent) { return; }
        const items = hit.parent.slots[hit.slot];
        if (name === 'up' && hit.index > 0) {
            [items[hit.index - 1], items[hit.index]] = [items[hit.index], items[hit.index - 1]];
        } else if (name === 'down' && hit.index < items.length - 1) {
            [items[hit.index + 1], items[hit.index]] = [items[hit.index], items[hit.index + 1]];
        } else if (name === 'dup') {
            const copy = reId(clone(hit.node));
            items.splice(hit.index + 1, 0, copy);
            selectedId = copy.id;
        } else if (name === 'del') {
            items.splice(hit.index, 1);
            selectedId = null;
        } else if (name === 'parent') {
            selectedId = hit.parent.id === 'root' ? null : hit.parent.id;
            renderAll();
            return;
        } else {
            return;
        }
        commit();
        renderAll();
    }

    function select(id) {
        selectedId = id;
        renderPanel();
        $$('.bld-node.is-selected', canvas).forEach((n) => n.classList.remove('is-selected'));
        if (id) { canvas.querySelector(`[data-id="${id}"]`)?.classList.add('is-selected'); }
    }

    /* ---------- Панель свойств ---------- */
    function controlFor(f, value, id) {
        const fid = `prop-${f.key}`;
        const hint = f.hint ? `<p class="field__helper">${esc(f.hint)}</p>` : '';
        if (f.type === 'checkbox') {
            return `<label class="check check--switch bld-prop-switch"><input class="switch" type="checkbox" role="switch" data-prop="${f.key}"${value ? ' checked' : ''}>${esc(f.label)}</label>`;
        }
        let control;
        if (f.type === 'select') {
            const options = typeof f.options === 'function' ? f.options() : f.options;
            control = `<div class="field__control bld-native-select"><select class="field__input" id="${fid}" data-prop="${f.key}">${options.map((o) => `<option value="${esc(o.value)}"${String(o.value) === String(value) ? ' selected' : ''}>${esc(o.label)}</option>`).join('')}</select>${icon('chevron-down', 20)}</div>`;
        } else if (f.type === 'textarea' || f.type === 'lines') {
            control = `<div class="field__control field__control--textarea"><textarea class="field__input" id="${fid}" data-prop="${f.key}" rows="${f.type === 'lines' ? 5 : 3}">${esc(value)}</textarea></div>`;
        } else {
            control = `<div class="field__control"><input class="field__input" id="${fid}" type="${f.type === 'number' ? 'number' : 'text'}" data-prop="${f.key}" value="${esc(value)}"></div>`;
        }
        return `<div class="field"><label class="field__label" for="${fid}">${esc(f.label)}</label>${control}${hint}</div>`;
    }

    function renderPanel() {
        const hit = selectedId && find(selectedId);
        if (!hit) {
            renderPagePanel();
            return;
        }
        const spec = COMPONENTS[hit.node.type];
        panel.innerHTML = `
            <div class="bld-panel__head">
                <div>
                    <p class="text-overline bld-panel__kicker">${esc(spec.group)}</p>
                    <h2 class="text-h4">${esc(spec.name)}</h2>
                </div>
                <button type="button" class="btn btn--ghost btn--icon btn--s" data-deselect aria-label="Снять выделение" data-tooltip="Снять выделение" data-tooltip-placement="left">${icon('x', 16)}</button>
            </div>
            <div class="layout layout--inline layout--gap-8">
                <button type="button" class="btn btn--secondary btn--s" data-act="up">${icon('arrow-up', 16)}Выше</button>
                <button type="button" class="btn btn--secondary btn--s" data-act="down">${icon('arrow-down', 16)}Ниже</button>
                <button type="button" class="btn btn--secondary btn--s" data-act="dup">${icon('plus', 16)}Копия</button>
                <button type="button" class="btn btn--ghost btn--s" data-act="del" style="color: var(--color-status-danger-text)">${icon('trash', 16)}Удалить</button>
            </div>
            <form class="layout layout--gap-16" data-props autocomplete="off">
                ${spec.fields.length ? spec.fields.map((f) => controlFor(f, hit.node.props[f.key], hit.node.id)).join('') : '<p class="text-body-m text-tertiary">У этого блока нет настроек.</p>'}
            </form>
            <details class="bld-snippet">
                <summary>${icon('chevron-down', 16)} HTML этого блока</summary>
                <pre><code>${esc(prettyHTML(renderNode(hit.node, false)))}</code></pre>
                <button type="button" class="btn btn--secondary btn--s" data-copy-node>${icon('copy', 16)}Скопировать блок</button>
            </details>`;
    }

    function renderPagePanel() {
        const rows = [];
        walk((n, depth) => {
            const spec = COMPONENTS[n.type];
            const label = n.props.label || n.props.title || n.props.text || n.props.button || '';
            rows.push(`<button type="button" class="bld-layer" data-select="${n.id}" style="padding-inline-start: ${12 + depth * 16}px">${icon(spec.icon, 16)}<span class="bld-layer__name">${esc(spec.name)}</span><span class="bld-layer__meta">${esc(String(label).slice(0, 28))}</span></button>`);
        });
        panel.innerHTML = `
            <div class="bld-panel__head">
                <div>
                    <p class="text-overline bld-panel__kicker">Страница</p>
                    <h2 class="text-h4">Настройки</h2>
                </div>
            </div>
            <form class="layout layout--gap-16" data-page-props autocomplete="off">
                ${controlFor({ key: 'gap', label: 'Расстояние между блоками', type: 'select', options: [8, 16, 24, 32, 48].map((v) => ({ value: String(v), label: `${v} px` })) }, page.gap)}
                ${controlFor({ key: 'prefix', label: 'Префикс id', type: 'text', hint: 'Добавляется к id полей и списков, чтобы они не пересеклись с другими на странице приложения' }, page.prefix)}
            </form>
            <div class="layout layout--gap-8">
                <p class="text-overline bld-panel__kicker">Структура</p>
                <div class="bld-layers">${rows.join('') || '<p class="text-body-s text-tertiary">Пока пусто. Перетащите компоненты из палитры на холст или нажмите на компонент в палитре.</p>'}</div>
            </div>`;
    }

    // Изменение свойств — холст перерисовывается сразу, в историю — по паузе
    let commitTimer;
    panel.addEventListener('input', (e) => {
        const ctl = e.target.closest('[data-prop]');
        if (!ctl) { return; }
        const key = ctl.dataset.prop;
        let value = ctl.type === 'checkbox' ? ctl.checked : ctl.value;
        if (ctl.type === 'number') { value = ctl.value === '' ? '' : Number(ctl.value); }

        if (ctl.closest('[data-page-props]')) {
            page[key] = key === 'prefix' ? value.replace(/[^\w-]/g, '') : value;
        } else {
            const hit = find(selectedId);
            if (!hit) { return; }
            hit.node.props[key] = value;
            syncSlots(hit.node);
        }
        renderCanvas();
        clearTimeout(commitTimer);
        commitTimer = setTimeout(() => {
            commit();
            const code = $('.bld-snippet code', panel);
            const hit = selectedId && find(selectedId);
            if (code && hit) { code.textContent = prettyHTML(renderNode(hit.node, false)); }
        }, 400);
    });
    panel.addEventListener('change', (e) => {
        if (e.target.closest('[data-prop]')) { clearTimeout(commitTimer); commit(); }
    });

    panel.addEventListener('click', async (e) => {
        const actBtn = e.target.closest('[data-act]');
        if (actBtn) { act(actBtn.dataset.act); return; }
        if (e.target.closest('[data-deselect]')) { select(null); return; }
        const layer = e.target.closest('[data-select]');
        if (layer) {
            select(layer.dataset.select);
            canvas.querySelector(`[data-id="${layer.dataset.select}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
            return;
        }
        if (e.target.closest('[data-copy-node]')) {
            const hit = find(selectedId);
            if (hit) { notifyCopy(await copyText(prettyHTML(renderNode(hit.node, false))), 'HTML блока скопирован'); }
        }
    });

    /* ---------- Холст: выбор и панель блока ---------- */
    canvas.addEventListener('click', (e) => {
        if (mode !== 'edit') { return; }
        e.preventDefault();
        const bar = e.target.closest('[data-bar] [data-act]');
        if (bar) { act(bar.dataset.act, bar.closest('.bld-node').dataset.id); return; }
        const node = e.target.closest('.bld-node');
        select(node ? node.dataset.id : null);
    });

    // Двойной клик по контейнеру без детей — подсказка
    canvas.addEventListener('dblclick', (e) => {
        if (mode === 'edit' && e.target.closest('[data-drop]:empty')) {
            window.Magic?.toast({ title: 'Пустая область', text: 'Перетащите сюда компонент или выделите контейнер и нажмите компонент в палитре.' });
        }
    });

    /* ---------- Перетаскивание ---------- */
    let drag = null;      // { kind: 'new' | 'move', type?, id? }
    let dropTarget = null;

    $('[data-palette]').addEventListener('dragstart', (e) => {
        const item = e.target.closest('[data-type]');
        if (!item) { return; }
        drag = { kind: 'new', type: item.dataset.type };
        e.dataTransfer.effectAllowed = 'copy';
        e.dataTransfer.setData('text/plain', item.dataset.type);
    });

    canvas.addEventListener('dragstart', (e) => {
        const node = e.target.closest?.('.bld-node');
        if (!node || mode !== 'edit') { e.preventDefault(); return; }
        drag = { kind: 'move', id: node.dataset.id };
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', node.dataset.id);
        requestAnimationFrame(() => node.classList.add('is-dragging'));
    });

    function computeDrop(e) {
        const zone = e.target.closest?.('[data-drop]');
        if (!zone || !canvas.contains(zone)) { return null; }
        const [parentId, slot] = zone.dataset.drop.split(':');
        if (drag?.kind === 'move') {
            const moving = find(drag.id)?.node;
            if (moving && contains(moving, parentId)) { return null; }   // нельзя вложить блок сам в себя
        }
        const children = [...zone.children].filter((c) => c.classList.contains('bld-node') && !c.classList.contains('is-dragging'));
        const allChildren = [...zone.children].filter((c) => c.classList.contains('bld-node'));
        let before = children.find((c) => {
            const r = c.getBoundingClientRect();
            return e.clientY < r.top + r.height / 2;
        });
        const index = before ? allChildren.indexOf(before) : allChildren.length;
        return { zone, parentId, slot: Number(slot), index, before, children };
    }

    function showIndicator(t) {
        const wrap = canvasWrap.getBoundingClientRect();
        const z = t.zone.getBoundingClientRect();
        let y;
        if (t.before) {
            y = t.before.getBoundingClientRect().top - 6;
        } else if (t.children.length) {
            y = t.children.at(-1).getBoundingClientRect().bottom + 6;
        } else {
            y = z.top + z.height / 2;
        }
        indicator.style.top = `${y - wrap.top + canvasWrap.scrollTop}px`;
        indicator.style.left = `${z.left - wrap.left + canvasWrap.scrollLeft}px`;
        indicator.style.width = `${z.width}px`;
        indicator.hidden = false;
        $$('.is-drop-target', canvas).forEach((el) => el.classList.remove('is-drop-target'));
        t.zone.classList.add('is-drop-target');
    }

    function clearDrag() {
        indicator.hidden = true;
        $$('.is-drop-target, .is-dragging', canvas).forEach((el) => el.classList.remove('is-drop-target', 'is-dragging'));
        drag = null;
        dropTarget = null;
    }

    canvas.addEventListener('dragover', (e) => {
        if (!drag || mode !== 'edit') { return; }
        dropTarget = computeDrop(e);
        if (!dropTarget) { indicator.hidden = true; return; }
        e.preventDefault();
        e.dataTransfer.dropEffect = drag.kind === 'new' ? 'copy' : 'move';
        showIndicator(dropTarget);
    });

    canvas.addEventListener('drop', (e) => {
        e.preventDefault();
        const t = dropTarget || computeDrop(e);
        const d = drag;
        clearDrag();
        if (!t || !d) { return; }
        if (d.kind === 'new') { add(d.type, [t.parentId, t.slot, t.index]); }
        else { move(d.id, t.parentId, t.slot, t.index); select(d.id); }
    });

    document.addEventListener('dragend', clearDrag);
    canvas.addEventListener('dragleave', (e) => {
        if (!canvas.contains(e.relatedTarget)) { indicator.hidden = true; }
    });

    /* ---------- Палитра ---------- */
    function renderPalette() {
        const groups = {};
        Object.values(COMPONENTS).forEach((c) => { (groups[c.group] ??= []).push(c); });
        $('[data-palette]').innerHTML = Object.entries(groups).map(([group, items]) => `
            <div class="bld-pal__group">
                <p class="text-overline bld-panel__kicker">${esc(group)}</p>
                ${items.map((c) => `<button type="button" class="bld-pal__item" draggable="true" data-type="${c.type}" title="Перетащите на холст или нажмите, чтобы добавить">${icon(c.icon, 18)}<span>${esc(c.name)}</span></button>`).join('')}
            </div>`).join('') + '<p class="bld-pal__empty text-body-s text-tertiary" hidden>Ничего не найдено</p>';
    }

    $('[data-palette]').addEventListener('click', (e) => {
        const item = e.target.closest('[data-type]');
        if (item) {
            if (mode !== 'edit') { setMode('edit'); }
            add(item.dataset.type);
        }
    });

    $('[data-palette-filter]').addEventListener('input', (e) => {
        const q = e.target.value.trim().toLowerCase();
        let total = 0;
        $$('.bld-pal__group').forEach((g) => {
            let shown = 0;
            $$('.bld-pal__item', g).forEach((it) => {
                const hit = !q || it.textContent.toLowerCase().includes(q);
                it.hidden = !hit;
                shown += hit;
            });
            g.hidden = !shown;
            total += shown;
        });
        $('.bld-pal__empty').hidden = total > 0;
    });

    /* ---------- Экспорт: форматирование HTML ---------- */
    const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
    const INLINE = new Set(['a', 'b', 'strong', 'em', 'i', 'span', 'code', 'small', 'label', 'svg', 'use', 'p', 'button', 'legend', 'summary', 'option', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'th', 'td', 'li', 'time', 'output']);
    const escText = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/ /g, '&nbsp;');
    const escAttr = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
    const openTag = (el) => `<${el.localName}${[...el.attributes].map((a) => (a.value === '' ? ` ${a.name}` : ` ${a.name}="${escAttr(a.value)}"`)).join('')}>`;
    const isFlat = (el) => [...el.childNodes].every((n) => n.nodeType === 3
        || (n.nodeType === 1 && INLINE.has(n.localName) && n.children.length <= 1 && isFlat(n)));
    const inline = (n) => (n.nodeType === 3 ? escText(n.textContent)
        : n.nodeType !== 1 ? ''
            : VOID.has(n.localName) ? openTag(n)
                : `${openTag(n)}${[...n.childNodes].map(inline).join('')}</${n.localName}>`);

    function serialize(node, depth = 0) {
        const pad = '    '.repeat(depth);
        if (node.nodeType === 3) {
            const t = node.textContent.replace(/\s+/g, ' ').trim();
            return t ? `${pad}${escText(t)}\n` : '';
        }
        if (node.nodeType !== 1) { return ''; }
        const el = node;
        if (VOID.has(el.localName)) { return `${pad}${openTag(el)}\n`; }
        const close = `</${el.localName}>`;
        if (el.localName === 'textarea' || el.localName === 'pre') { return `${pad}${openTag(el)}${escText(el.textContent)}${close}\n`; }
        if (!el.childNodes.length) { return `${pad}${openTag(el)}${close}\n`; }
        if (isFlat(el)) {
            const line = `${pad}${openTag(el)}${[...el.childNodes].map(inline).join('').replace(/\s+/g, ' ').trim()}${close}`;
            if (line.length <= 140 || !el.children.length) { return `${line}\n`; }
        }
        return `${pad}${openTag(el)}\n${[...el.childNodes].map((n) => serialize(n, depth + 1)).join('')}${pad}${close}\n`;
    }

    function prettyHTML(html) {
        const tpl = document.createElement('template');
        tpl.innerHTML = html;
        return [...tpl.content.childNodes].map((n) => serialize(n)).join('').trim();
    }

    const exportHTML = () => `<!-- Собрано в конструкторе Magic 2.0. Нужны css/app.css, js/components.js и SVG-спрайт иконок. -->\n${prettyHTML(renderPage(false))}`;

    async function copyText(text) {
        try {
            await navigator.clipboard.writeText(text);
            return true;
        } catch {
            const area = Object.assign(document.createElement('textarea'), { value: text });
            area.style.cssText = 'position:fixed;opacity:0;inset:0';
            document.body.append(area);
            area.select();
            const ok = document.execCommand('copy');
            area.remove();
            return ok;
        }
    }

    const notifyCopy = (ok, title) => window.Magic?.toast(ok
        ? { type: 'success', title, text: 'Вставьте его в шаблон страницы приложения.', timeout: 3000 }
        : { type: 'danger', title: 'Не удалось скопировать', text: 'Откройте «Код» и скопируйте вручную.' });

    function download(name, text, type) {
        const url = URL.createObjectURL(new Blob([text], { type }));
        const a = Object.assign(document.createElement('a'), { href: url, download: name });
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    /* ---------- Шапка: команды ---------- */
    function setMode(next) {
        mode = next;
        $$('[name="bld-mode"]').forEach((r) => { r.checked = r.value === mode; });
        document.body.classList.toggle('is-preview', mode === 'preview');
        renderCanvas();
    }

    $$('[name="bld-mode"]').forEach((r) => r.addEventListener('change', () => setMode(r.value)));

    const codeDialog = $('#bld-code-dialog');
    const confirmDialog = $('#bld-clear-dialog');

    const commands = {
        undo,
        redo,
        copy: async () => {
            if (!page.root.slots[0].length) {
                window.Magic?.toast({ type: 'warning', title: 'Страница пустая', text: 'Добавьте компоненты на холст.' });
                return;
            }
            notifyCopy(await copyText(exportHTML()), 'HTML страницы скопирован');
        },
        code: () => {
            $('.bld-code code', codeDialog).textContent = exportHTML();
            codeDialog.showModal();
        },
        'copy-dialog': async () => { notifyCopy(await copyText(exportHTML()), 'HTML страницы скопирован'); },
        'download-html': () => download('page.html', exportHTML(), 'text/html'),
        save: () => download('magic-page.json', JSON.stringify(page, null, 2), 'application/json'),
        open: () => $('[data-import]').click(),
        template: () => {
            if (page.root.slots[0].length) { confirmDialog.dataset.next = 'template'; confirmDialog.showModal(); return; }
            loadTemplate();
        },
        clear: () => {
            if (!page.root.slots[0].length) { return; }
            confirmDialog.dataset.next = 'clear';
            confirmDialog.showModal();
        },
    };

    document.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-cmd]');
        if (btn && commands[btn.dataset.cmd]) {
            btn.closest('[popover]')?.hidePopover();
            commands[btn.dataset.cmd]();
        }
    });

    confirmDialog.addEventListener('close', () => {
        if (confirmDialog.returnValue !== 'confirm') { return; }
        selectedId = null;
        if (confirmDialog.dataset.next === 'template') {
            loadTemplate();
        } else {
            page.root.slots = [[]];
            commit();
            renderAll();
        }
    });

    $('[data-import]').addEventListener('change', async (e) => {
        const file = e.target.files[0];
        e.target.value = '';
        if (!file) { return; }
        try {
            const data = JSON.parse(await file.text());
            if (!data?.root?.slots) { throw new Error('format'); }
            page = { ...emptyPage(), ...data };
            selectedId = null;
            commit();
            renderAll();
            window.Magic?.toast({ type: 'success', title: 'Проект открыт', text: file.name });
        } catch {
            window.Magic?.toast({ type: 'danger', title: 'Не удалось открыть файл', text: 'Нужен JSON, сохранённый конструктором.' });
        }
    });

    /* ---------- Клавиатура ---------- */
    document.addEventListener('keydown', (e) => {
        const typing = e.target.closest('input, textarea, select, [contenteditable]');
        const mod = e.ctrlKey || e.metaKey;
        if (mod && e.code === 'KeyZ' && !typing) { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
        if (mod && e.code === 'KeyY' && !typing) { e.preventDefault(); redo(); return; }
        if (typing || !selectedId || document.querySelector('dialog[open]')) { return; }
        if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); act('del'); }
        else if (mod && e.code === 'KeyD') { e.preventDefault(); act('dup'); }
        else if (e.altKey && e.key === 'ArrowUp') { e.preventDefault(); act('up'); }
        else if (e.altKey && e.key === 'ArrowDown') { e.preventDefault(); act('down'); }
        else if (e.key === 'Escape') { select(null); }
    });

    /* ---------- Шаблон-пример ---------- */
    function loadTemplate() {
        const n = (type, props = {}, slots) => {
            const node = createNode(type);
            Object.assign(node.props, props);
            syncSlots(node);
            if (slots) { node.slots = slots; }
            return node;
        };
        page = { ...emptyPage(), seq: page.seq };
        page.root.slots[0] = [
            n('breadcrumbs', { items: 'Приложения | #\nДоступы | #\nНовая заявка' }),
            n('heading', { text: 'Заявка на доступ', level: '1' }),
            n('text', { text: 'Выберите приложение и роль — заявка уйдёт владельцу приложения. Обычно её рассматривают в течение дня.' }),
            n('stepper', { current: 2 }),
            n('grid', { cols: '2-1', gap: '24' }, [
                [n('section', { title: 'Данные заявки' }, [[
                    n('form', { action: '/requests', method: 'post' }, [[
                        n('select', { label: 'Приложение', labelPos: 'inline', options: 'Data Base CC\nМониторинг CC\nРепортер\nОпросы', value: 'Data Base CC' }),
                        n('select', { label: 'Подразделение', labelPos: 'inline', native: true, name: 'department', options: '1 | Финансы\n2 | Бухгалтерия\n3 | Сервисы' }),
                        n('input', { label: 'Срок доступа до', labelPos: 'inline', type: 'date', placeholder: 'ДД.ММ.ГГГГ' }),
                        n('radio', { legend: 'Уровень доступа', name: 'access', labelPos: 'inline', inline: true }),
                        n('textarea', { label: 'Для каких задач нужен доступ', required: true }),
                        n('switch', { label: 'Уведомить меня о решении на почту' }),
                        n('buttons', { items: 'Отмена | secondary\nОтправить заявку | primary' }),
                    ]]),
                ]])],
                [
                    n('alert', { type: 'info', title: 'Срок рассмотрения', text: 'Владелец приложения отвечает в течение рабочего дня.', closable: false }),
                    n('accordion'),
                ],
            ]),
        ];
        selectedId = null;
        commit();
        renderAll();
    }

    /* ---------- Старт ---------- */
    renderPalette();
    let saved = null;
    try { saved = localStorage.getItem(STORAGE_KEY); } catch { /* без хранилища */ }
    if (saved) {
        try {
            page = { ...emptyPage(), ...JSON.parse(saved) };
            lastSaved = JSON.stringify(page);
        } catch { page = emptyPage(); }
        renderAll();
    } else {
        lastSaved = JSON.stringify(page);
        loadTemplate();
        history.past = [];
        syncToolbar();
    }
})();
