/* ============================================================
   Magic 2.0 — витрина компонентов (components.html)

   • Кнопка «Скопировать вёрстку» у каждого компонента копирует
     чистую разметку примера: без обёрток раскладки витрины
     (.sb-row, .sb-col, .sb-grid, .sb-cell) и подписей (.sb-caption).
   • Разметка снимается ДО запуска components.js — копируется
     исходное состояние, а не то, что изменили скрипты.
     Исключение — примеры с data-copy-rendered (календарь):
     их разметку строит JS, поэтому копируется результат.
   • «Показать код» — та же разметка с подсветкой.
   • Оглавление: фильтр по названию и подсветка текущего раздела.

   Подключать ПЕРЕД components.js (оба с defer — порядок сохраняется).
   ============================================================ */
(() => {
    'use strict';

    const $ = (sel, root = document) => root.querySelector(sel);
    const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

    /* ---------- Сериализация разметки ---------- */
    const LAYOUT = '.sb-row, .sb-col, .sb-grid, .sb-cell';
    const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
    const INLINE = new Set(['a', 'b', 'strong', 'em', 'i', 'span', 'code', 'small', 'label', 'svg', 'use', 'p', 'button', 'legend', 'summary', 'option', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'th', 'td', 'dt', 'dd', 'li', 'time', 'output']);
    const INDENT = '    ';

    const escText = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/ /g, '&nbsp;');
    const escAttr = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;');

    const openTag = (el) => {
        const attrs = [...el.attributes]
            .filter((a) => !a.name.startsWith('data-magic'))   // служебные метки components.js
            .map((a) => (a.value === '' ? ` ${a.name}` : ` ${a.name}="${escAttr(a.value)}"`))
            .join('');
        return `<${el.localName}${attrs}>`;
    };

    /** Элемент целиком помещается в одну строку */
    const isFlat = (el) => [...el.childNodes].every((n) =>
        n.nodeType === Node.TEXT_NODE
        || (n.nodeType === Node.ELEMENT_NODE && INLINE.has(n.localName) && n.children.length <= 1 && isFlat(n)));

    function serialize(node, depth = 0) {
        const pad = INDENT.repeat(depth);

        if (node.nodeType === Node.TEXT_NODE) {
            const text = node.textContent.replace(/\s+/g, ' ').trim();
            return text ? `${pad}${escText(text)}\n` : '';
        }
        if (node.nodeType === Node.COMMENT_NODE) {
            return `${pad}<!-- ${node.textContent.trim()} -->\n`;
        }
        if (node.nodeType !== Node.ELEMENT_NODE) { return ''; }

        const el = node;
        const name = el.localName;
        if (VOID.has(name)) { return `${pad}${openTag(el)}\n`; }

        const close = `</${name}>`;
        // Содержимое <template>, <textarea>, <pre> — как есть
        if (name === 'textarea' || name === 'pre') {
            return `${pad}${openTag(el)}${escText(el.textContent)}${close}\n`;
        }
        if (!el.childNodes.length) { return `${pad}${openTag(el)}${close}\n`; }

        if (isFlat(el)) {
            const inner = [...el.childNodes].map(inline).join('').replace(/\s+/g, ' ').trim();
            const line = `${pad}${openTag(el)}${inner}${close}`;
            if (line.length <= 140 || !el.children.length) { return `${line}\n`; }
        }

        const inner = [...el.childNodes].map((n) => serialize(n, depth + 1)).join('');
        return `${pad}${openTag(el)}\n${inner}${pad}${close}\n`;
    }

    function inline(node) {
        if (node.nodeType === Node.TEXT_NODE) { return escText(node.textContent); }
        if (node.nodeType !== Node.ELEMENT_NODE) { return ''; }
        if (VOID.has(node.localName)) { return openTag(node); }
        return `${openTag(node)}${[...node.childNodes].map(inline).join('')}</${node.localName}>`;
    }

    /** Чистая копия превью: без раскладки и подписей витрины */
    function cleanMarkup(preview) {
        const clone = preview.cloneNode(true);
        $$('.sb-caption, [data-sb-omit]', clone).forEach((el) => el.remove());
        // Обёртки раскладки разворачиваем изнутри наружу
        $$(LAYOUT, clone).reverse().forEach((el) => el.replaceWith(...el.childNodes));
        return [...clone.childNodes].map((n) => serialize(n, 0)).join('').trim();
    }

    /* ---------- Подсветка HTML ---------- */
    function highlight(code) {
        const html = escText(code);
        return html
            .replace(/(&lt;!--[\s\S]*?--&gt;)/g, '<span class="tok-com">$1</span>')
            .replace(/(&lt;\/?)([a-z][\w-]*)([\s\S]*?)(\/?&gt;)/g, (m, open, tag, attrs, end) => {
                const a = attrs.replace(/([\w:-]+)(=)(&quot;[\s\S]*?&quot;|"[^"]*")/g,
                    '<span class="tok-attr">$1</span>$2<span class="tok-val">$3</span>');
                return `${open}<span class="tok-tag">${tag}</span>${a}${end}`;
            });
    }

    /* ---------- Буфер обмена ---------- */
    async function copyText(text) {
        try {
            await navigator.clipboard.writeText(text);
            return true;
        } catch {
            // Фолбэк для старых браузеров и запрета Clipboard API
            const area = Object.assign(document.createElement('textarea'), { value: text });
            area.setAttribute('readonly', '');
            area.style.cssText = 'position:fixed;opacity:0;inset:0';
            document.body.append(area);
            area.select();
            const ok = document.execCommand('copy');
            area.remove();
            return ok;
        }
    }

    const live = Object.assign(document.createElement('div'), { className: 'visually-hidden' });
    live.setAttribute('aria-live', 'polite');
    document.body.append(live);

    function confirmCopy(btn, ok) {
        const label = $('[data-copy-label]', btn);
        const initial = btn.dataset.label ??= label?.textContent ?? '';
        btn.classList.toggle('is-copied', ok);
        if (label) { label.textContent = ok ? 'Скопировано' : 'Не удалось'; }
        live.textContent = ok ? 'Вёрстка скопирована в буфер обмена' : 'Не удалось скопировать';
        clearTimeout(btn._timer);
        btn._timer = setTimeout(() => {
            btn.classList.remove('is-copied');
            if (label) { label.textContent = initial; }
        }, 1600);
    }

    /* ---------- Снимок разметки до запуска components.js ---------- */
    const snapshots = new Map();
    $$('[data-snippet]').forEach((preview) => {
        if (!preview.hasAttribute('data-copy-rendered')) {
            snapshots.set(preview, cleanMarkup(preview));
        }
    });

    const markupOf = (preview) => (preview.hasAttribute('data-copy-rendered')
        ? cleanMarkup(preview)
        : snapshots.get(preview));

    // Кнопки копирования
    document.addEventListener('click', async (e) => {
        const btn = e.target.closest('[data-copy]');
        if (!btn) { return; }
        const source = btn.dataset.copy
            ? document.getElementById(btn.dataset.copy)
            : btn.closest('.sb-item')?.querySelector('[data-snippet]');
        if (!source) { return; }
        const text = source.matches('textarea, script, pre')
            ? source.textContent.trim()
            : markupOf(source);
        confirmCopy(btn, await copyText(text));
    });

    // «Показать код» — заполняется при первом открытии
    $$('.sb-code').forEach((details) => {
        details.addEventListener('toggle', () => {
            if (!details.open || details.dataset.ready) { return; }
            const preview = details.closest('.sb-item')?.querySelector('[data-snippet]');
            $('code', details).innerHTML = highlight(markupOf(preview));
            details.dataset.ready = '1';
        });
    });

    // Цвета и иконки копируются кликом
    document.addEventListener('click', async (e) => {
        const swatch = e.target.closest('[data-copy-text]');
        if (!swatch) { return; }
        const ok = await copyText(swatch.dataset.copyText);
        live.textContent = ok ? `Скопировано: ${swatch.dataset.copyText}` : 'Не удалось скопировать';
        window.Magic?.toast({
            type: ok ? 'success' : 'danger',
            title: ok ? 'Скопировано' : 'Не удалось скопировать',
            text: swatch.dataset.copyText,
            timeout: 2000,
        });
    });

    // Демонстрация настоящих тостов
    const DEMO_TOASTS = {
        info: ['Обновление портала', 'В субботу с 22:00 до 23:00 сервисы будут недоступны.'],
        success: ['Заявка отправлена', 'Доступ к «Data Base CC» будет выдан в течение дня.'],
        warning: ['Срок доступа истекает', 'Доступ к «Репортер» закончится через 3 дня.'],
        danger: ['Не удалось сохранить', 'Проверьте соединение и повторите попытку.'],
    };
    document.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-demo-toast]');
        if (!btn) { return; }
        const [title, text] = DEMO_TOASTS[btn.dataset.demoToast];
        window.Magic?.toast({ type: btn.dataset.demoToast, title, text });
    });

    // Итог модального окна — тостом, чтобы было видно, что форма сработала
    document.addEventListener('close', (e) => {
        if (!e.target.matches?.('dialog.modal')) { return; }
        const v = e.target.returnValue;
        if (v === 'send') { window.Magic?.toast({ type: 'success', title: 'Заявка отправлена', text: 'Владелец приложения получит её в течение минуты.' }); }
        if (v === 'delete') { window.Magic?.toast({ type: 'danger', title: 'Приложение удалено', text: 'Это демонстрация: на самом деле ничего не удалено.' }); }
    }, true);

    /* ---------- Оглавление: фильтр и текущий раздел ---------- */
    const nav = $('.sb-nav');
    const filter = $('[data-nav-filter]');
    const links = $$('.sb-nav .menu__item');

    filter?.addEventListener('input', () => {
        const q = filter.value.trim().toLowerCase();
        let visible = 0;
        $$('.sb-nav__group', nav).forEach((group) => {
            let shown = 0;
            $$('.menu__item', group).forEach((link) => {
                const hit = !q || link.textContent.toLowerCase().includes(q);
                link.hidden = !hit;
                shown += hit;
            });
            group.hidden = !shown;
            visible += shown;
        });
        $('.sb-nav__empty', nav).hidden = visible > 0;
    });

    // Scrollspy: aria-current у пункта, чья карточка сейчас на экране
    const byId = new Map(links.map((a) => [a.hash.slice(1), a]));
    const spy = new IntersectionObserver((entries) => {
        entries.filter((en) => en.isIntersecting).forEach((en) => {
            links.forEach((a) => a.removeAttribute('aria-current'));
            const link = byId.get(en.target.id);
            link?.setAttribute('aria-current', 'page');
            link?.scrollIntoView({ block: 'nearest' });
        });
    }, { rootMargin: '-80px 0px -70% 0px' });
    $$('.sb-item[id]').forEach((item) => spy.observe(item));
})();
