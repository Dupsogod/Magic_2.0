/* ============================================================
   Magic 2.0 — поведение компонентов библиотеки (vanilla JS, ES2022)

   Подключение:  <script src="js/components.js" defer></script>
   Компоненты находятся по data-атрибутам и инициализируются сами.
   Для разметки, добавленной позже: Magic.init(контейнер).

   Что можно без JS (работает на одной вёрстке):
     Button, Checkbox, Radio, Switch, Tag, Badge, Avatar, Progress,
     Spinner, Skeleton, Tooltip (data-tooltip), Segmented control,
     Breadcrumbs, Accordion (<details>), Card, Dropdown menu
     (Popover API: popovertarget), Modal с формой method="dialog".

   Что добавляет этот файл:
     позиционирование выпадающих панелей, Select, Multiselect,
     Search (очистка), Number input, Textarea (счётчик), Slider,
     File dropzone, Date picker / Calendar, Tabs (клавиатура),
     Pagination, Data table (выбор строк, сортировка), Alert/Toast
     (закрытие, Magic.toast()), Modal (data-modal-open),
     Checkbox indeterminate, показ пароля.

   Обёртка — IIFE, а не модуль: страницы открываются по file://,
   где модули блокируются политикой CORS.
   ============================================================ */
(() => {
    'use strict';

    const $ = (sel, root = document) => root.querySelector(sel);
    const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

    /** Инициализирует каждый элемент один раз */
    const once = (el, key) => {
        const flag = `magic${key}`;
        if (el.dataset[flag]) { return false; }
        el.dataset[flag] = '1';
        return true;
    };

    const icon = (name, size = 20) =>
        `<svg class="icon icon--${size}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;

    /* --------------------------------------------------------
       Выпадающие панели (Popover API)
       Панель открывает кнопка с popovertarget="id" — это делает
       сам браузер (Esc и клик мимо закрывают её без JS). Здесь
       только позиционирование: под кнопкой с отступом 4 px, с
       переворотом вверх, если внизу не хватает места.
       -------------------------------------------------------- */
    const GAP = 4;

    const anchorOf = (popover) =>
        popover._anchor
        || document.querySelector(`[popovertarget="${popover.id}"]`);

    const place = (popover) => {
        const anchor = popover.dataset.anchor
            ? document.getElementById(popover.dataset.anchor)
            : anchorOf(popover);
        if (!anchor) { return; }

        const r = anchor.getBoundingClientRect();
        const fit = popover.classList.contains('menu--fit');
        if (fit) { popover.style.inlineSize = `${r.width}px`; }

        const { width, height } = popover.getBoundingClientRect();
        const vw = document.documentElement.clientWidth;
        const vh = document.documentElement.clientHeight;

        let top = r.bottom + GAP;
        if (top + height > vh - 8 && r.top - GAP - height > 8) {
            top = r.top - GAP - height;
        }

        let left = popover.dataset.align === 'end' ? r.right - width : r.left;
        left = Math.min(Math.max(8, left), vw - width - 8);

        popover.style.top = `${Math.round(top)}px`;
        popover.style.left = `${Math.round(left)}px`;
    };

    const openPopovers = new Set();
    const reposition = () => openPopovers.forEach(place);
    window.addEventListener('resize', reposition);
    window.addEventListener('scroll', reposition, { capture: true, passive: true });

    function initPopover(popover) {
        if (!once(popover, 'Popover')) { return; }
        popover.addEventListener('beforetoggle', (e) => {
            const trigger = anchorOf(popover);
            if (e.newState === 'open') {
                openPopovers.add(popover);
                // Позиция считается после того, как панель получила размеры
                requestAnimationFrame(() => place(popover));
                place(popover);
            } else {
                openPopovers.delete(popover);
            }
            trigger?.setAttribute('aria-expanded', String(e.newState === 'open'));
        });
    }

    /* Навигация стрелками по пунктам меню / списка */
    function initMenuKeys(menu) {
        if (!once(menu, 'MenuKeys')) { return; }
        const items = () => $$('.menu__item:not(:disabled):not([aria-disabled="true"])', menu);

        menu.addEventListener('keydown', (e) => {
            const list = items();
            const i = list.indexOf(document.activeElement);
            const go = (n) => { e.preventDefault(); list[(n + list.length) % list.length]?.focus(); };
            if (e.key === 'ArrowDown') { go(i + 1); }
            else if (e.key === 'ArrowUp') { go(i - 1); }
            else if (e.key === 'Home') { go(0); }
            else if (e.key === 'End') { go(list.length - 1); }
        });

        menu.addEventListener('toggle', (e) => {
            if (e.newState !== 'open') { return; }
            const target = $('[aria-selected="true"], [aria-checked="true"]', menu) || items()[0];
            target?.focus({ preventScroll: true });
        });
    }

    /* --------------------------------------------------------
       Select — одиночный выбор
       -------------------------------------------------------- */
    function initSelect(root) {
        if (!once(root, 'Select')) { return; }
        const trigger = $('.select__trigger', root);
        const value = $('.select__value', root);
        const list = $('[role="listbox"]', root);
        const input = $('input[type="hidden"]', root);
        if (!trigger || !list) { return; }

        list.addEventListener('click', (e) => {
            const option = e.target.closest('[role="option"]');
            if (!option || option.disabled || option.getAttribute('aria-disabled') === 'true') { return; }

            $$('[role="option"]', list).forEach((o) => o.setAttribute('aria-selected', String(o === option)));
            value.textContent = $('.menu__label', option)?.textContent ?? option.textContent.trim();
            value.removeAttribute('data-empty');
            if (input) {
                input.value = option.dataset.value ?? value.textContent;
                input.dispatchEvent(new Event('change', { bubbles: true }));
            }
            root.classList.remove('field--error');
            list.hidePopover();
            trigger.focus();
        });
    }

    /* --------------------------------------------------------
       Multiselect — выбранные значения тегами внутри поля
       -------------------------------------------------------- */
    function initMultiselect(root) {
        if (!once(root, 'Multiselect')) { return; }
        const values = $('.multiselect__values', root);
        const list = $('[role="listbox"]', root);
        const input = $('input[type="hidden"]', root);
        const placeholder = values?.dataset.placeholder ?? 'Выберите значения';

        const render = () => {
            const chosen = $$('[role="option"][aria-selected="true"]', list);
            values.innerHTML = chosen.length
                ? chosen.map((o) => `
                    <span class="tag">${o.dataset.value}<span class="tag__remove" role="button" tabindex="-1" data-remove="${o.dataset.value}" aria-label="Убрать «${o.dataset.value}»">${icon('x', 14)}</span></span>`).join('')
                : `<span class="select__value" data-empty>${placeholder}</span>`;
            if (input) { input.value = chosen.map((o) => o.dataset.value).join(','); }
        };

        list.addEventListener('click', (e) => {
            const option = e.target.closest('[role="option"]');
            if (!option || option.disabled) { return; }
            option.setAttribute('aria-selected', String(option.getAttribute('aria-selected') !== 'true'));
            render();
            requestAnimationFrame(() => place(list));
        });

        // Крестик на теге убирает значение, не открывая список
        values.addEventListener('click', (e) => {
            const remove = e.target.closest('[data-remove]');
            if (!remove) { return; }
            e.preventDefault();
            e.stopPropagation();
            $(`[role="option"][data-value="${CSS.escape(remove.dataset.remove)}"]`, list)
                ?.setAttribute('aria-selected', 'false');
            render();
        });

        render();
    }

    /* --------------------------------------------------------
       Поля: очистка поиска, степпер числа, счётчик, пароль
       -------------------------------------------------------- */
    function initSearch(root) {
        if (!once(root, 'Search')) { return; }
        const input = $('.field__input', root);
        $('[data-clear]', root)?.addEventListener('click', () => {
            input.value = '';
            input.dispatchEvent(new Event('input', { bubbles: true }));
            input.focus();
        });
    }

    function initNumber(root) {
        if (!once(root, 'Number')) { return; }
        const input = $('.field__input', root);
        const down = $('[data-step="down"]', root);
        const up = $('[data-step="up"]', root);

        const sync = () => {
            const v = input.valueAsNumber;
            const min = input.min === '' ? -Infinity : Number(input.min);
            const max = input.max === '' ? Infinity : Number(input.max);
            if (down) { down.disabled = input.disabled || v <= min; }
            if (up) { up.disabled = input.disabled || v >= max; }
        };

        const step = (dir) => {
            if (Number.isNaN(input.valueAsNumber)) { input.value = input.min || '0'; }
            dir > 0 ? input.stepUp() : input.stepDown();
            input.dispatchEvent(new Event('input', { bubbles: true }));
            input.dispatchEvent(new Event('change', { bubbles: true }));
            sync();
        };

        down?.addEventListener('click', () => step(-1));
        up?.addEventListener('click', () => step(1));
        input.addEventListener('input', sync);
        sync();
    }

    function initCounter(input) {
        if (!once(input, 'Counter')) { return; }
        const counter = input.closest('.field')?.querySelector('.field__counter');
        if (!counter) { return; }
        const max = input.maxLength > 0 ? input.maxLength : null;
        const update = () => { counter.textContent = max ? `${input.value.length} / ${max}` : String(input.value.length); };
        input.addEventListener('input', update);
        update();
    }

    function initReveal(btn) {
        if (!once(btn, 'Reveal')) { return; }
        btn.addEventListener('click', () => {
            const input = btn.closest('.field__control')?.querySelector('.field__input');
            if (!input) { return; }
            const shown = input.type === 'text';
            input.type = shown ? 'password' : 'text';
            btn.setAttribute('aria-pressed', String(!shown));
            btn.setAttribute('aria-label', shown ? 'Показать пароль' : 'Скрыть пароль');
            input.focus();
        });
    }

    /* --------------------------------------------------------
       Slider — заполнение дорожки и вывод значения
       -------------------------------------------------------- */
    function initSlider(root) {
        if (!once(root, 'Slider')) { return; }
        const track = $('.slider__track', root);
        const inputs = $$('.slider__input', root);
        const output = $('.slider__value', root);
        const [a, b] = inputs;

        const pct = (input) => ((input.valueAsNumber - input.min) / (input.max - input.min)) * 100;

        const update = (e) => {
            if (b) {
                // Ползунки не «перепрыгивают» друг через друга
                if (a.valueAsNumber > b.valueAsNumber) {
                    if (e?.target === a) { a.value = b.value; } else { b.value = a.value; }
                }
                track.style.setProperty('--from', `${pct(a)}%`);
                track.style.setProperty('--to', `${pct(b)}%`);
                if (output) { output.textContent = `${a.value} – ${b.value}`; }
                // Верхним делаем ползунок, который тянут, — иначе у правого края
                // левый бегунок оказался бы недоступен
                a.style.zIndex = e?.target === a ? '2' : '1';
            } else {
                track.style.setProperty('--from', '0%');
                track.style.setProperty('--to', `${pct(a)}%`);
                if (output) { output.textContent = a.value; }
            }
        };

        inputs.forEach((input) => input.addEventListener('input', update));
        update();
    }

    /* --------------------------------------------------------
       File dropzone — перетаскивание и выбор файлов
       -------------------------------------------------------- */
    const formatSize = (bytes) => bytes < 1024 * 1024
        ? `${Math.max(1, Math.round(bytes / 1024))} КБ`
        : `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} МБ`;

    function initDropzone(zone) {
        if (!once(zone, 'Dropzone')) { return; }
        const input = $('input[type="file"]', zone);
        const listId = zone.dataset.dropzone;
        const list = listId ? document.getElementById(listId) : null;
        const maxSize = Number(zone.dataset.maxSize || 10 * 1024 * 1024);

        const addFiles = (files) => {
            let hasError = false;
            for (const file of files) {
                const tooBig = file.size > maxSize;
                hasError ||= tooBig;
                if (!list) { continue; }
                const item = document.createElement('div');
                item.className = `file-item${tooBig ? ' file-item--error' : ''}`;
                item.innerHTML = `
                    <span class="file-item__icon">${icon('file')}</span>
                    <span class="file-item__info">
                        <span class="file-item__name"></span>
                        <span class="file-item__meta">${tooBig ? 'Файл больше 10 МБ' : `${formatSize(file.size)} · загружен`}</span>
                    </span>
                    <button type="button" class="close-btn" data-dismiss aria-label="Удалить файл">${icon(tooBig ? 'x' : 'trash')}</button>`;
                $('.file-item__name', item).textContent = file.name;
                list.append(item);
            }
            zone.classList.toggle('dropzone--error', hasError);
        };

        ['dragenter', 'dragover'].forEach((type) => zone.addEventListener(type, (e) => {
            if (input?.disabled) { return; }
            e.preventDefault();
            zone.classList.add('is-dragover');
        }));
        ['dragleave', 'drop'].forEach((type) => zone.addEventListener(type, (e) => {
            if (type === 'dragleave' && zone.contains(e.relatedTarget)) { return; }
            zone.classList.remove('is-dragover');
        }));
        zone.addEventListener('drop', (e) => {
            if (input?.disabled) { return; }
            e.preventDefault();
            addFiles(e.dataTransfer.files);
        });
        input?.addEventListener('change', () => { addFiles(input.files); input.value = ''; });
    }

    /* --------------------------------------------------------
       Calendar / Date picker
       Неделя начинается с понедельника. Названия — через Intl.
       -------------------------------------------------------- */
    const pad = (n) => String(n).padStart(2, '0');
    const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const toRu = (d) => `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
    const fromRu = (s) => {
        const m = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(s.trim());
        if (!m) { return null; }
        const d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
        return d.getMonth() === Number(m[2]) - 1 ? d : null;
    };
    const monthFmt = new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric' });
    const dayFmt = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
    const WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

    function renderCalendar(cal) {
        const view = new Date(cal._view);
        const selected = cal.dataset.value ? new Date(`${cal.dataset.value}T00:00`) : null;
        const today = cal.dataset.today ? new Date(`${cal.dataset.today}T00:00`) : new Date();
        const first = new Date(view.getFullYear(), view.getMonth(), 1);
        const start = new Date(first);
        start.setDate(1 - ((first.getDay() + 6) % 7));     // понедельник

        let cells = '';
        for (let i = 0; i < 42; i += 1) {
            const d = new Date(start);
            d.setDate(start.getDate() + i);
            const outside = d.getMonth() !== view.getMonth();
            const iso = toISO(d);
            cells += `<button type="button" class="calendar__day${outside ? ' is-outside' : ''}"
                data-date="${iso}" aria-label="${dayFmt.format(d)}"
                aria-pressed="${selected && iso === toISO(selected) ? 'true' : 'false'}"
                ${iso === toISO(today) ? 'aria-current="date"' : ''}
                tabindex="-1">${d.getDate()}</button>`;
        }

        cal.innerHTML = `
            <div class="calendar__header">
                <button type="button" class="btn btn--ghost btn--icon btn--s" data-cal="-1" aria-label="Предыдущий месяц">${icon('chevron-left', 16)}</button>
                <p class="calendar__title" aria-live="polite">${monthFmt.format(view).replace(' г.', '')}</p>
                <button type="button" class="btn btn--ghost btn--icon btn--s" data-cal="1" aria-label="Следующий месяц">${icon('chevron-right', 16)}</button>
            </div>
            <div class="calendar__grid" role="grid">
                ${WEEKDAYS.map((w) => `<span class="calendar__weekday text-caption">${w}</span>`).join('')}
                ${cells}
            </div>`;

        // Фокус — «roving tabindex»: в сетку попадаем одним Tab
        const focusDay = $('[aria-pressed="true"]', cal) || $('[aria-current="date"]', cal)
            || $('.calendar__day:not(.is-outside)', cal);
        focusDay?.setAttribute('tabindex', '0');
    }

    function initCalendar(cal) {
        if (!once(cal, 'Calendar')) { return; }
        const base = cal.dataset.value || cal.dataset.today;
        const d = base ? new Date(`${base}T00:00`) : new Date();
        cal._view = new Date(d.getFullYear(), d.getMonth(), 1);
        renderCalendar(cal);

        cal.addEventListener('click', (e) => {
            const nav = e.target.closest('[data-cal]');
            if (nav) {
                cal._view.setMonth(cal._view.getMonth() + Number(nav.dataset.cal));
                renderCalendar(cal);
                $(`[data-cal="${nav.dataset.cal}"]`, cal)?.focus();
                return;
            }
            const day = e.target.closest('.calendar__day');
            if (!day || day.disabled) { return; }
            cal.dataset.value = day.dataset.date;
            const picked = new Date(`${day.dataset.date}T00:00`);
            if (picked.getMonth() !== cal._view.getMonth()) {
                cal._view = new Date(picked.getFullYear(), picked.getMonth(), 1);
            }
            renderCalendar(cal);
            $(`[data-date="${day.dataset.date}"]`, cal)?.focus();
            cal.dispatchEvent(new CustomEvent('magic:date', { bubbles: true, detail: { date: picked } }));
        });

        // Стрелки двигают фокус по дням
        cal.addEventListener('keydown', (e) => {
            const day = e.target.closest('.calendar__day');
            if (!day) { return; }
            const shift = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
            if (!shift) { return; }
            e.preventDefault();
            const next = new Date(`${day.dataset.date}T00:00`);
            next.setDate(next.getDate() + shift);
            if (next.getMonth() !== cal._view.getMonth()) {
                cal._view = new Date(next.getFullYear(), next.getMonth(), 1);
                renderCalendar(cal);
            }
            const target = $(`[data-date="${toISO(next)}"]`, cal);
            $$('.calendar__day[tabindex="0"]', cal).forEach((b) => b.setAttribute('tabindex', '-1'));
            target?.setAttribute('tabindex', '0');
            target?.focus();
        });
    }

    function initDatepicker(root) {
        if (!once(root, 'Datepicker')) { return; }
        const input = $('.field__input', root);
        const cal = $('.calendar', root);
        if (!input || !cal) { return; }

        cal.addEventListener('magic:date', (e) => {
            input.value = toRu(e.detail.date);
            input.dispatchEvent(new Event('change', { bubbles: true }));
            cal.hidePopover?.();
            input.focus();
        });

        // Введённая руками дата открывает календарь на нужном месяце
        input.addEventListener('change', () => {
            const d = fromRu(input.value);
            if (!d) { return; }
            cal.dataset.value = toISO(d);
            cal._view = new Date(d.getFullYear(), d.getMonth(), 1);
            renderCalendar(cal);
        });

        // Маска ДД.ММ.ГГГГ
        input.addEventListener('input', (e) => {
            if (e.inputType?.startsWith('delete')) { return; }
            const digits = input.value.replace(/\D/g, '').slice(0, 8);
            input.value = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join('.');
        });
    }

    /* --------------------------------------------------------
       Tabs — WAI-ARIA Tabs: стрелки, Home/End, панели
       -------------------------------------------------------- */
    function initTabs(list) {
        if (!once(list, 'Tabs')) { return; }
        const tabs = () => $$('[role="tab"]:not(:disabled)', list);

        const select = (tab) => {
            $$('[role="tab"]', list).forEach((t) => {
                const on = t === tab;
                t.setAttribute('aria-selected', String(on));
                t.tabIndex = on ? 0 : -1;
                const panel = document.getElementById(t.getAttribute('aria-controls'));
                if (panel) { panel.hidden = !on; }
            });
        };

        list.addEventListener('click', (e) => {
            const tab = e.target.closest('[role="tab"]');
            if (tab && !tab.disabled) { select(tab); }
        });

        list.addEventListener('keydown', (e) => {
            const all = tabs();
            const i = all.indexOf(document.activeElement);
            const map = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: all.length - 1 };
            if (!(e.key in map) || i < 0) { return; }
            e.preventDefault();
            const next = all[(map[e.key] + all.length) % all.length];
            next.focus();
            select(next);
        });

        select($('[role="tab"][aria-selected="true"]', list) || tabs()[0]);
    }

    /* --------------------------------------------------------
       Pagination — демонстрационное переключение страниц
       (в боевом коде это ссылки ?page=N или запрос к API)
       -------------------------------------------------------- */
    function initPagination(nav) {
        if (!once(nav, 'Pagination')) { return; }
        const total = Number(nav.dataset.pages || 12);
        const perPage = Number(nav.dataset.perPage || 10);
        const totalItems = Number(nav.dataset.total || total * perPage);
        let current = Number($('[aria-current="page"]', nav)?.textContent || 1);

        const pages = () => {
            // Как в макете: 1 2 3 … 12 — соседи текущей страницы и края
            if (total <= 6) { return Array.from({ length: total }, (_, i) => i + 1); }
            if (current <= 2) { return [1, 2, 3, '…', total]; }
            if (current >= total - 1) { return [1, '…', total - 2, total - 1, total]; }
            const list = [1];
            if (current - 1 > 2) { list.push('…'); }
            for (let p = Math.max(2, current - 1); p <= Math.min(total - 1, current + 1); p += 1) { list.push(p); }
            if (current + 1 < total - 1) { list.push('…'); }
            list.push(total);
            return list;
        };

        const render = () => {
            const ul = $('ul', nav);
            ul.innerHTML = `
                <li><button type="button" class="page-item page-item--nav" data-page="prev" aria-label="Предыдущая страница" ${current === 1 ? 'disabled' : ''}>${icon('chevron-left')}</button></li>
                ${pages().map((p) => p === '…'
                    ? '<li><span class="page-item page-item--ellipsis" aria-hidden="true">…</span></li>'
                    : `<li><button type="button" class="page-item" data-page="${p}" ${p === current ? 'aria-current="page"' : ''} aria-label="Страница ${p}">${p}</button></li>`).join('')}
                <li><button type="button" class="page-item page-item--nav" data-page="next" aria-label="Следующая страница" ${current === total ? 'disabled' : ''}>${icon('chevron-right')}</button></li>`;
            const summary = $('.pagination__summary', nav);
            if (summary) {
                const from = (current - 1) * perPage + 1;
                summary.textContent = `Показано ${from}–${Math.min(from + perPage - 1, totalItems)} из ${totalItems}`;
            }
        };

        nav.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-page]');
            if (!btn || btn.disabled) { return; }
            const p = btn.dataset.page;
            current = p === 'prev' ? current - 1 : p === 'next' ? current + 1 : Number(p);
            render();
            $(`[data-page="${current}"]`, nav)?.focus();
        });

        render();
    }

    /* --------------------------------------------------------
       Data table — выбор строк («выбрать всё» с indeterminate)
       и сортировка по aria-sort
       -------------------------------------------------------- */
    function initTable(table) {
        if (!once(table, 'Table')) { return; }
        const all = $('thead .table__select', table);
        const rows = () => $$('tbody .table__select', table);

        const syncAll = () => {
            if (!all) { return; }
            const boxes = rows();
            const checked = boxes.filter((b) => b.checked).length;
            all.checked = checked === boxes.length && checked > 0;
            all.indeterminate = checked > 0 && checked < boxes.length;
            boxes.forEach((b) => b.closest('tr').setAttribute('aria-selected', String(b.checked)));
        };

        all?.addEventListener('change', () => {
            rows().forEach((b) => { b.checked = all.checked; });
            syncAll();
        });
        table.addEventListener('change', (e) => {
            if (e.target.matches('tbody .table__select')) { syncAll(); }
        });

        table.addEventListener('click', (e) => {
            const btn = e.target.closest('.table__sort');
            if (!btn) { return; }
            const th = btn.closest('th');
            const dir = th.getAttribute('aria-sort') === 'ascending' ? 'descending' : 'ascending';
            $$('th[aria-sort]', table).forEach((h) => h.removeAttribute('aria-sort'));
            th.setAttribute('aria-sort', dir);

            const col = [...th.parentElement.children].indexOf(th);
            const tbody = table.tBodies[0];
            const key = (tr) => tr.children[col]?.dataset.sort ?? tr.children[col]?.textContent.trim() ?? '';
            const collator = new Intl.Collator('ru', { numeric: true, sensitivity: 'base' });
            const sorted = [...tbody.rows].sort((a, b) => collator.compare(key(a), key(b)) * (dir === 'ascending' ? 1 : -1));
            tbody.append(...sorted);
        });

        syncAll();
    }

    /* --------------------------------------------------------
       Alert / Toast / File item — закрытие (data-dismiss)
       -------------------------------------------------------- */
    const removeAnimated = (el) => {
        el.classList.add('is-leaving');
        const done = () => el.remove();
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) { done(); return; }
        el.addEventListener('transitionend', done, { once: true });
        setTimeout(done, 300);
    };

    document.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-dismiss]');
        if (!btn) { return; }
        const target = btn.closest('.alert, .toast, .file-item, .tag');
        if (target) { removeAnimated(target); }
    });

    // Переключаемый тег-фильтр: <button class="tag" aria-pressed="false">
    document.addEventListener('click', (e) => {
        const tag = e.target.closest('button.tag[aria-pressed]');
        if (tag && !tag.disabled) {
            tag.setAttribute('aria-pressed', String(tag.getAttribute('aria-pressed') !== 'true'));
        }
    });

    /** Magic.toast({ type: 'info'|'success'|'warning'|'danger', title, text, timeout }) */
    const TOAST_ICONS = { info: 'info', success: 'check-circle', warning: 'alert-triangle', danger: 'x-circle' };

    function toast({ type = 'info', title = '', text = '', timeout = 5000 } = {}) {
        let region = $('.toast-region');
        if (!region) {
            region = document.createElement('div');
            region.className = 'toast-region';
            region.setAttribute('aria-live', 'polite');
            document.body.append(region);
        }
        const el = document.createElement('div');
        el.className = `toast toast--${type}`;
        el.setAttribute('role', type === 'danger' ? 'alert' : 'status');
        el.innerHTML = `
            <span class="toast__icon">${icon(TOAST_ICONS[type] ?? 'info', 18)}</span>
            <div class="toast__body"><p class="toast__title"></p><p class="toast__text"></p></div>
            <button type="button" class="close-btn" data-dismiss aria-label="Закрыть">${icon('x', 16)}</button>`;
        $('.toast__title', el).textContent = title;
        $('.toast__text', el).textContent = text;
        region.append(el);

        // Таймер останавливается, пока курсор над уведомлением
        let timer;
        const start = () => { if (timeout) { timer = setTimeout(() => removeAnimated(el), timeout); } };
        el.addEventListener('mouseenter', () => clearTimeout(timer));
        el.addEventListener('mouseleave', start);
        start();
        return el;
    }

    /* --------------------------------------------------------
       Modal — <dialog>: открытие кнопкой data-modal-open="id",
       закрытие формой method="dialog", Esc и кликом по подложке
       -------------------------------------------------------- */
    document.addEventListener('click', (e) => {
        const opener = e.target.closest('[data-modal-open]');
        if (opener) {
            document.getElementById(opener.dataset.modalOpen)?.showModal();
            return;
        }
        // Клик по подложке: событие приходит на сам <dialog>
        if (e.target.matches('dialog.modal[open]')) {
            const r = e.target.getBoundingClientRect();
            const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
            if (!inside) { e.target.close('cancel'); }
        }
    });

    /* --------------------------------------------------------
       Инициализация
       -------------------------------------------------------- */
    function init(root = document) {
        $$('[popover]', root).forEach(initPopover);
        $$('.menu[popover]', root).forEach(initMenuKeys);
        $$('[data-select]', root).forEach(initSelect);
        $$('[data-multiselect]', root).forEach(initMultiselect);
        $$('[data-search]', root).forEach(initSearch);
        $$('[data-number]', root).forEach(initNumber);
        $$('[data-counter]', root).forEach(initCounter);
        $$('[data-reveal]', root).forEach(initReveal);
        $$('[data-slider]', root).forEach(initSlider);
        $$('[data-dropzone]', root).forEach(initDropzone);
        $$('[data-calendar]', root).forEach(initCalendar);
        $$('[data-datepicker]', root).forEach(initDatepicker);
        $$('[role="tablist"][data-tabs]', root).forEach(initTabs);
        $$('[data-pagination]', root).forEach(initPagination);
        $$('table[data-table]', root).forEach(initTable);
        $$('[data-indeterminate]', root).forEach((el) => { el.indeterminate = true; });
    }

    window.Magic = Object.freeze({ init, toast });

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => init());
    } else {
        init();
    }
})();
