/* ============================================================
   Magic 2.0 — конструктор страниц: описание компонентов

   Каждый компонент — это:
     name      название в палитре
     group     раздел палитры
     icon      иконка в палитре (из спрайта)
     props     значения по умолчанию
     fields    поля панели свойств: { key, label, type, options?, hint? }
               type: text | textarea | lines | select | checkbox | number
     slots     (для контейнеров) сколько областей для вложенных блоков
     render(p, ctx, slots) → HTML-строка — та же разметка, что
               в библиотеке компонентов (components.html)

   ctx.uid('x') даёт уникальный id внутри страницы (для label/for,
   popover и т. п.), ctx.edit — признак режима редактирования.
   ============================================================ */
(() => {
    'use strict';

    const esc = (s = '') => String(s)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

    const ic = (name, size = 20, cls = '') => (name
        ? `<svg class="icon icon--${size}${cls ? ` ${cls}` : ''}" aria-hidden="true"><use href="#i-${name}"></use></svg>`
        : '');

    /** «Текст | вариант» → [текст, вариант] */
    const lines = (text) => String(text || '').split('\n').map((l) => l.trim()).filter(Boolean);
    const parts = (line) => line.split('|').map((x) => x.trim());

    const ICON_NONE = { value: '', label: '— нет —' };
    let iconOptions = [ICON_NONE];
    const icons = () => iconOptions;

    const opt = (...pairs) => pairs.map(([value, label]) => ({ value, label }));

    const VARIANTS = opt(['primary', 'Primary'], ['secondary', 'Secondary'], ['outline', 'Outline'], ['ghost', 'Ghost'], ['danger', 'Danger'], ['link', 'Link']);
    const SIZES = opt(['s', 'S · 32'], ['', 'M · 40'], ['l', 'L · 48']);
    const FIELD_SIZES = opt(['', 'M · 40'], ['l', 'L · 48']);
    const LABEL_POS = opt(['top', 'Над полем'], ['inline', 'Слева от поля']);
    const STATUS = opt(['', 'Neutral'], ['accent', 'Accent'], ['success', 'Success'], ['warning', 'Warning'], ['danger', 'Danger'], ['info', 'Info']);
    const ALERTS = opt(['info', 'Info'], ['success', 'Success'], ['warning', 'Warning'], ['danger', 'Danger']);
    const ALERT_ICON = { info: 'info', success: 'check-circle', warning: 'alert-triangle', danger: 'x-circle' };
    const GAPS = opt(['8', '8 px'], ['16', '16 px'], ['24', '24 px'], ['32', '32 px'], ['48', '48 px']);

    /* ---------- Общие куски разметки ---------- */

    const btnClass = (variant, size, extra = '') =>
        `btn btn--${variant}${size ? ` btn--${size}` : ''}${extra}`;

    /** Обёртка поля формы: подпись + контрол + подсказка */
    function field(p, ctx, control, { label = true, footer = '' } = {}) {
        const cls = ['field'];
        if (p.size) { cls.push(`field--${p.size}`); }
        if (p.labelPos === 'inline') { cls.push('field--inline'); }
        if (p.error) { cls.push('field--error'); }
        const lbl = label && p.label ? `<label class="field__label" for="${ctx.uid('in')}">${esc(p.label)}</label>` : '';
        const helper = footer || (p.helper ? `<p class="field__helper">${esc(p.helper)}</p>` : '');
        return `<div class="${cls.join(' ')}"${ctx.extra || ''}>${lbl}${control}${helper}</div>`;
    }

    const C = {};
    const def = (type, spec) => { C[type] = { type, ...spec }; };

    /* ======================= Макет ======================= */

    def('grid', {
        name: 'Сетка колонок', group: 'Макет', icon: 'grid',
        props: { cols: '2', gap: '24' },
        fields: [
            { key: 'cols', label: 'Колонки', type: 'select', options: opt(['2', '2 равные'], ['3', '3 равные'], ['4', '4 равные'], ['1-2', '1 : 2'], ['2-1', '2 : 1']) },
            { key: 'gap', label: 'Расстояние', type: 'select', options: GAPS },
        ],
        slots: (p) => (p.cols.includes('-') ? 2 : Number(p.cols)),
        render: (p, ctx, slots) => {
            const cols = slots.map((s, i) => `<div class="layout__col"${ctx.slot(i)}>${s}</div>`).join('');
            return `<div class="layout layout--grid layout--cols-${p.cols} layout--gap-${p.gap}">${cols}</div>`;
        },
    });

    def('section', {
        name: 'Карточка-секция', group: 'Макет', icon: 'file',
        props: { title: 'Заголовок секции', gap: '16' },
        fields: [
            { key: 'title', label: 'Заголовок', type: 'text', hint: 'Пусто — без заголовка' },
            { key: 'gap', label: 'Расстояние внутри', type: 'select', options: GAPS },
        ],
        slots: () => 1,
        render: (p, ctx, slots) => `<section class="card">${p.title ? `<h3 class="card__title text-h4">${esc(p.title)}</h3>` : ''}<div class="layout layout--gap-${p.gap}"${ctx.slot(0)}>${slots[0]}</div></section>`,
    });

    def('form', {
        name: 'Форма', group: 'Макет', icon: 'edit',
        props: { action: '', method: 'post', gap: '16' },
        fields: [
            { key: 'action', label: 'Адрес отправки (action)', type: 'text' },
            { key: 'method', label: 'Метод', type: 'select', options: opt(['post', 'POST'], ['get', 'GET'], ['dialog', 'dialog (внутри окна)']) },
            { key: 'gap', label: 'Отступ между полями', type: 'select', options: opt(['12', '12 px'], ['16', '16 px'], ['24', '24 px']) },
        ],
        slots: () => 1,
        render: (p, ctx, slots) => `<form class="form${p.gap === '16' ? '' : ` form--gap-${p.gap}`}"${p.action ? ` action="${esc(p.action)}"` : ''} method="${p.method}"${ctx.slot(0)}>${slots[0]}</form>`,
    });

    def('divider', {
        name: 'Разделитель', group: 'Макет', icon: 'minus',
        props: {}, fields: [],
        render: () => '<hr class="divider">',
    });

    /* ======================= Текст ======================= */

    def('heading', {
        name: 'Заголовок', group: 'Текст', icon: 'menu',
        props: { text: 'Заголовок страницы', level: '2' },
        fields: [
            { key: 'text', label: 'Текст', type: 'text' },
            { key: 'level', label: 'Уровень', type: 'select', options: opt(['1', 'H1 · 32'], ['2', 'H2 · 24'], ['3', 'H3 · 20'], ['4', 'H4 · 18'], ['5', 'H5 · 16']) },
        ],
        render: (p) => `<h${p.level} class="text-h${p.level}">${esc(p.text)}</h${p.level}>`,
    });

    def('text', {
        name: 'Текст', group: 'Текст', icon: 'menu',
        props: { text: 'Описание раздела: что здесь можно сделать и зачем.', size: 'm', tone: 'secondary' },
        fields: [
            { key: 'text', label: 'Текст', type: 'textarea' },
            { key: 'size', label: 'Размер', type: 'select', options: opt(['l', 'Body L · 16'], ['m', 'Body M · 14'], ['s', 'Body S · 12']) },
            { key: 'tone', label: 'Цвет', type: 'select', options: opt(['primary', 'Основной'], ['secondary', 'Вторичный'], ['tertiary', 'Третичный']) },
        ],
        render: (p) => `<p class="text-body-${p.size} text-${p.tone}">${esc(p.text).replace(/\n/g, '<br>')}</p>`,
    });

    /* ======================= Кнопки ======================= */

    def('button', {
        name: 'Кнопка', group: 'Кнопки', icon: 'plus',
        props: { label: 'Кнопка', variant: 'primary', size: '', iconLeft: '', iconRight: '', href: '', block: false, disabled: false },
        fields: [
            { key: 'label', label: 'Текст', type: 'text' },
            { key: 'variant', label: 'Вариант', type: 'select', options: VARIANTS },
            { key: 'size', label: 'Размер', type: 'select', options: SIZES },
            { key: 'iconLeft', label: 'Иконка слева', type: 'select', options: icons },
            { key: 'iconRight', label: 'Иконка справа', type: 'select', options: icons },
            { key: 'href', label: 'Ссылка', type: 'text', hint: 'Если задана — кнопка станет ссылкой <a>' },
            { key: 'block', label: 'На всю ширину', type: 'checkbox' },
            { key: 'disabled', label: 'Неактивна', type: 'checkbox' },
        ],
        render: (p) => {
            const cls = btnClass(p.variant, p.size, p.block ? ' btn--block' : '');
            const isz = p.size === 's' ? 16 : 20;
            const inner = `${ic(p.iconLeft, isz)}${esc(p.label)}${ic(p.iconRight, isz)}`;
            return p.href
                ? `<a class="${cls}" href="${esc(p.href)}"${p.disabled ? ' aria-disabled="true"' : ''}>${inner}</a>`
                : `<button type="button" class="${cls}"${p.disabled ? ' disabled' : ''}>${inner}</button>`;
        },
    });

    def('buttons', {
        name: 'Ряд кнопок', group: 'Кнопки', icon: 'more-horizontal',
        props: { items: 'Отмена | secondary\nОтправить | primary', size: '', align: 'end' },
        fields: [
            { key: 'items', label: 'Кнопки', type: 'lines', hint: 'По одной в строке: «Текст | вариант» (primary, secondary, outline, ghost, danger, link)' },
            { key: 'size', label: 'Размер', type: 'select', options: SIZES },
            { key: 'align', label: 'Выравнивание', type: 'select', options: opt(['start', 'Слева'], ['center', 'По центру'], ['end', 'Справа'], ['between', 'По краям']) },
        ],
        render: (p) => {
            const justify = p.align === 'start' ? '' : ` layout--justify-${p.align}`;
            const btns = lines(p.items).map((l) => {
                const [text, variant = 'secondary'] = parts(l);
                return `<button type="button" class="${btnClass(variant, p.size)}">${esc(text)}</button>`;
            }).join('');
            return `<div class="layout layout--inline${justify}">${btns}</div>`;
        },
    });

    def('iconButton', {
        name: 'Кнопка-иконка', group: 'Кнопки', icon: 'settings',
        props: { icon: 'settings', label: 'Настройки', variant: 'ghost', size: '', tooltip: true },
        fields: [
            { key: 'icon', label: 'Иконка', type: 'select', options: () => icons().slice(1) },
            { key: 'label', label: 'Подпись (aria-label)', type: 'text' },
            { key: 'variant', label: 'Вариант', type: 'select', options: VARIANTS.slice(0, 4) },
            { key: 'size', label: 'Размер', type: 'select', options: SIZES },
            { key: 'tooltip', label: 'Подсказка при наведении', type: 'checkbox' },
        ],
        render: (p) => `<button type="button" class="${btnClass(p.variant, p.size, ' btn--icon')}" aria-label="${esc(p.label)}"${p.tooltip ? ` data-tooltip="${esc(p.label)}"` : ''}>${ic(p.icon, p.size === 's' ? 16 : 24)}</button>`,
    });

    /* ======================= Формы ======================= */

    const FIELD_COMMON = [
        { key: 'label', label: 'Подпись', type: 'text' },
        { key: 'labelPos', label: 'Подпись', type: 'select', options: LABEL_POS },
        { key: 'size', label: 'Размер', type: 'select', options: FIELD_SIZES },
        { key: 'helper', label: 'Подсказка / текст ошибки', type: 'text' },
        { key: 'required', label: 'Обязательное', type: 'checkbox' },
        { key: 'error', label: 'Состояние ошибки', type: 'checkbox' },
        { key: 'disabled', label: 'Неактивно', type: 'checkbox' },
    ];

    def('input', {
        name: 'Поле ввода', group: 'Формы', icon: 'edit',
        props: { label: 'Название поля', labelPos: 'top', type: 'text', name: '', placeholder: 'Введите значение', value: '', icon: '', size: '', helper: '', required: false, error: false, disabled: false },
        fields: [
            FIELD_COMMON[0], FIELD_COMMON[1],
            { key: 'type', label: 'Тип', type: 'select', options: opt(['text', 'Текст'], ['email', 'Email'], ['password', 'Пароль'], ['tel', 'Телефон'], ['url', 'Ссылка'], ['date', 'Дата (поле с календарём)']) },
            { key: 'name', label: 'Имя поля (name)', type: 'text' },
            { key: 'placeholder', label: 'Плейсхолдер', type: 'text' },
            { key: 'value', label: 'Значение', type: 'text' },
            { key: 'icon', label: 'Иконка слева', type: 'select', options: icons },
            ...FIELD_COMMON.slice(2),
        ],
        render: (p, ctx) => {
            const id = ctx.uid('in');
            const attrs = `${p.name ? ` name="${esc(p.name)}"` : ''}${p.required ? ' required' : ''}${p.disabled ? ' disabled' : ''}`;
            if (p.type === 'date') {
                const calId = ctx.uid('cal');
                const ctl = ctx.uid('ctl');
                const control = `<div class="field__control" id="${ctl}"><input class="field__input" id="${id}" type="text" inputmode="numeric" placeholder="${esc(p.placeholder || 'ДД.ММ.ГГГГ')}" value="${esc(p.value)}" autocomplete="off"${attrs}><button type="button" class="field__action" popovertarget="${calId}" aria-label="Открыть календарь"${p.disabled ? ' disabled' : ''}>${ic('calendar')}</button></div><div class="calendar" id="${calId}" popover data-calendar data-anchor="${ctl}" aria-label="Выбор даты"></div>`;
                return field(p, { ...ctx, extra: ' data-datepicker' }, control);
            }
            const reveal = p.type === 'password'
                ? `<button type="button" class="field__reveal" data-reveal aria-pressed="false" aria-label="Показать пароль"><svg class="icon icon-eye" aria-hidden="true"><use href="#i-eye"></use></svg><svg class="icon icon-eye-off" aria-hidden="true"><use href="#i-eye-off"></use></svg></button>`
                : '';
            const control = `<div class="field__control">${ic(p.icon)}<input class="field__input" id="${id}" type="${p.type}" placeholder="${esc(p.placeholder)}"${p.value ? ` value="${esc(p.value)}"` : ''}${attrs}>${reveal}</div>`;
            return field(p, ctx, control);
        },
    });

    def('textarea', {
        name: 'Многострочное поле', group: 'Формы', icon: 'file',
        props: { label: 'Комментарий', labelPos: 'top', name: '', placeholder: 'Введите комментарий', maxlength: 500, size: '', helper: '', required: false, error: false, disabled: false },
        fields: [
            FIELD_COMMON[0], FIELD_COMMON[1],
            { key: 'name', label: 'Имя поля (name)', type: 'text' },
            { key: 'placeholder', label: 'Плейсхолдер', type: 'text' },
            { key: 'maxlength', label: 'Максимум символов (0 — без счётчика)', type: 'number' },
            ...FIELD_COMMON.slice(3),
        ],
        render: (p, ctx) => {
            const max = Number(p.maxlength) || 0;
            const control = `<div class="field__control field__control--textarea"><textarea class="field__input" id="${ctx.uid('in')}" placeholder="${esc(p.placeholder)}"${p.name ? ` name="${esc(p.name)}"` : ''}${max ? ` maxlength="${max}" data-counter` : ''}${p.required ? ' required' : ''}${p.disabled ? ' disabled' : ''}></textarea></div>`;
            const footer = max
                ? `<div class="field__footer"><p class="field__helper">${esc(p.helper)}</p><span class="field__counter" aria-live="polite">0 / ${max}</span></div>`
                : '';
            return field(p, ctx, control, { footer });
        },
    });

    def('select', {
        name: 'Выпадающий список', group: 'Формы', icon: 'chevron-down',
        props: { label: 'Подразделение', labelPos: 'top', native: false, name: '', placeholder: 'Выберите значение', options: 'Финансы и бухгалтерия\nРабота с контрагентами\nАдм. документы', value: '', size: '', helper: '', required: false, error: false, disabled: false },
        fields: [
            FIELD_COMMON[0], FIELD_COMMON[1],
            { key: 'native', label: 'Нативный <select> (варианты отдаёт сервер)', type: 'checkbox' },
            { key: 'name', label: 'Имя поля (name)', type: 'text' },
            { key: 'placeholder', label: 'Плейсхолдер', type: 'text' },
            { key: 'options', label: 'Варианты', type: 'lines', hint: 'По одному в строке; для нативного можно «значение | текст»' },
            { key: 'value', label: 'Выбрано', type: 'text', hint: 'Текст одного из вариантов' },
            FIELD_COMMON[2], FIELD_COMMON[3], FIELD_COMMON[4], FIELD_COMMON[5], FIELD_COMMON[6],
        ],
        render: (p, ctx) => {
            if (p.native) {
                const opts = lines(p.options).map((l) => {
                    const [a, b] = parts(l);
                    const [val, text] = b === undefined ? [a, a] : [a, b];
                    return `<option value="${esc(val)}"${text === p.value ? ' selected' : ''}>${esc(text)}</option>`;
                }).join('');
                const control = `<div class="field__control"><select class="field__input" id="${ctx.uid('in')}"${p.name ? ` name="${esc(p.name)}"` : ''}${p.required ? ' required' : ''}${p.disabled ? ' disabled' : ''}><option value="">${esc(p.placeholder)}</option>${opts}</select></div>`;
                return field(p, ctx, control);
            }
            const label = ctx.uid('lbl');
            const list = ctx.uid('list');
            const val = ctx.uid('val');
            const items = lines(p.options).map((o) => `<button type="button" class="menu__item" role="option" data-value="${esc(o)}" aria-selected="${o === p.value}"><span class="menu__label">${esc(o)}</span>${ic('check', 20, 'menu__check')}</button>`).join('');
            const cls = ['field'];
            if (p.size) { cls.push(`field--${p.size}`); }
            if (p.labelPos === 'inline') { cls.push('field--inline'); }
            if (p.error) { cls.push('field--error'); }
            const value = p.value
                ? `<span class="select__value" id="${val}">${esc(p.value)}</span>`
                : `<span class="select__value" id="${val}" data-empty>${esc(p.placeholder)}</span>`;
            return `<div class="${cls.join(' ')}" data-select><span class="field__label" id="${label}">${esc(p.label)}</span><button type="button" class="field__control select__trigger" popovertarget="${list}" aria-haspopup="listbox" aria-expanded="false" aria-labelledby="${label} ${val}"${p.disabled ? ' disabled' : ''}>${value}${ic('chevron-down', 20, 'select__chevron')}</button><div class="menu menu--fit" id="${list}" popover role="listbox" aria-labelledby="${label}">${items}</div><input type="hidden"${p.name ? ` name="${esc(p.name)}"` : ''} value="${esc(p.value)}">${p.helper ? `<p class="field__helper">${esc(p.helper)}</p>` : ''}</div>`;
        },
    });

    def('multiselect', {
        name: 'Множественный выбор', group: 'Формы', icon: 'check',
        props: { label: 'Подразделения', name: '', options: 'Финансы\nБухгалтерия\nРабота с контрагентами\nСервисы', selected: 'Финансы\nБухгалтерия', disabled: false },
        fields: [
            { key: 'label', label: 'Подпись', type: 'text' },
            { key: 'name', label: 'Имя поля (name)', type: 'text' },
            { key: 'options', label: 'Варианты', type: 'lines', hint: 'По одному в строке' },
            { key: 'selected', label: 'Выбраны', type: 'lines', hint: 'Тексты выбранных вариантов' },
            { key: 'disabled', label: 'Неактивно', type: 'checkbox' },
        ],
        render: (p, ctx) => {
            const label = ctx.uid('lbl');
            const list = ctx.uid('list');
            const sel = new Set(lines(p.selected));
            const items = lines(p.options).map((o) => `<button type="button" class="menu__item" role="option" data-value="${esc(o)}" aria-selected="${sel.has(o)}"><span class="menu__label">${esc(o)}</span>${ic('check', 20, 'menu__check')}</button>`).join('');
            return `<div class="field" data-multiselect><span class="field__label" id="${label}">${esc(p.label)}</span><button type="button" class="field__control select__trigger multiselect__trigger" popovertarget="${list}" aria-haspopup="listbox" aria-expanded="false" aria-labelledby="${label}"${p.disabled ? ' disabled' : ''}><span class="multiselect__values" data-placeholder="Выберите значения"></span>${ic('chevron-down', 20, 'select__chevron')}</button><div class="menu menu--fit" id="${list}" popover role="listbox" aria-multiselectable="true" aria-labelledby="${label}">${items}</div><input type="hidden"${p.name ? ` name="${esc(p.name)}"` : ''}></div>`;
        },
    });

    def('search', {
        name: 'Поиск', group: 'Формы', icon: 'search',
        props: { placeholder: 'Введите запрос', name: 'q' },
        fields: [
            { key: 'placeholder', label: 'Плейсхолдер', type: 'text' },
            { key: 'name', label: 'Имя поля (name)', type: 'text' },
        ],
        render: (p) => `<div class="field search" data-search><div class="field__control">${ic('search')}<input class="field__input" type="search" placeholder="${esc(p.placeholder)}" aria-label="${esc(p.placeholder)}"${p.name ? ` name="${esc(p.name)}"` : ''}><button type="button" class="field__action" data-clear aria-label="Очистить">${ic('x')}</button></div></div>`,
    });

    def('number', {
        name: 'Числовое поле', group: 'Формы', icon: 'plus',
        props: { label: 'Количество', labelPos: 'top', name: '', value: 1, min: 0, max: 99, size: '', helper: '', disabled: false },
        fields: [
            FIELD_COMMON[0], FIELD_COMMON[1],
            { key: 'name', label: 'Имя поля (name)', type: 'text' },
            { key: 'value', label: 'Значение', type: 'number' },
            { key: 'min', label: 'Минимум', type: 'number' },
            { key: 'max', label: 'Максимум', type: 'number' },
            FIELD_COMMON[2], FIELD_COMMON[3], FIELD_COMMON[6],
        ],
        render: (p, ctx) => {
            const d = p.disabled ? ' disabled' : '';
            const control = `<div class="field__control"><input class="field__input" id="${ctx.uid('in')}" type="number" inputmode="numeric" value="${Number(p.value)}" min="${Number(p.min)}" max="${Number(p.max)}" step="1"${p.name ? ` name="${esc(p.name)}"` : ''}${d}><div class="number__steps"><button type="button" class="number__step" data-step="down" aria-label="Уменьшить"${d}>${ic('minus', 16)}</button><button type="button" class="number__step" data-step="up" aria-label="Увеличить"${d}>${ic('plus', 16)}</button></div></div>`;
            return field(p, { ...ctx, extra: ' data-number' }, control).replace('class="field', 'class="field number');
        },
    });

    def('checkbox', {
        name: 'Чекбокс', group: 'Формы', icon: 'check',
        props: { label: 'Согласен с правилами', name: '', checked: false, disabled: false },
        fields: [
            { key: 'label', label: 'Подпись', type: 'text' },
            { key: 'name', label: 'Имя поля (name)', type: 'text' },
            { key: 'checked', label: 'Отмечен', type: 'checkbox' },
            { key: 'disabled', label: 'Неактивен', type: 'checkbox' },
        ],
        render: (p) => `<label class="check"><input class="checkbox" type="checkbox"${p.name ? ` name="${esc(p.name)}"` : ''}${p.checked ? ' checked' : ''}${p.disabled ? ' disabled' : ''}>${esc(p.label)}</label>`,
    });

    def('radio', {
        name: 'Радиокнопки', group: 'Формы', icon: 'check-circle',
        props: { legend: 'Уровень доступа', labelPos: 'top', inline: false, name: 'access', options: 'Чтение\nЧтение и запись\nАдминистратор', checked: 1, helper: '', error: false, disabled: false },
        fields: [
            { key: 'legend', label: 'Подпись группы', type: 'text' },
            { key: 'labelPos', label: 'Подпись', type: 'select', options: LABEL_POS },
            { key: 'inline', label: 'Варианты в ряд', type: 'checkbox' },
            { key: 'name', label: 'Имя группы (name)', type: 'text' },
            { key: 'options', label: 'Варианты', type: 'lines', hint: 'По одному в строке; можно «значение | текст»' },
            { key: 'checked', label: 'Выбран вариант №', type: 'number' },
            { key: 'helper', label: 'Подсказка / текст ошибки', type: 'text' },
            { key: 'error', label: 'Состояние ошибки', type: 'checkbox' },
            { key: 'disabled', label: 'Неактивна', type: 'checkbox' },
        ],
        render: (p, ctx) => {
            const name = esc(p.name || ctx.uid('r'));
            const items = lines(p.options).map((l, i) => {
                const [a, b] = parts(l);
                const [val, text] = b === undefined ? [a, a] : [a, b];
                return `<label class="check"><input class="radio" type="radio" name="${name}" value="${esc(val)}"${i + 1 === Number(p.checked) ? ' checked' : ''}>${esc(text)}</label>`;
            }).join('');
            const cls = `field${p.labelPos === 'inline' ? ' field--inline' : ''}${p.error ? ' field--error' : ''}`;
            return `<fieldset class="${cls}"${p.disabled ? ' disabled' : ''}><legend class="field__label">${esc(p.legend)}</legend><div class="choice-group${p.inline ? ' choice-group--inline' : ''}">${items}</div>${p.helper ? `<p class="field__helper">${esc(p.helper)}</p>` : ''}</fieldset>`;
        },
    });

    def('switch', {
        name: 'Переключатель', group: 'Формы', icon: 'settings',
        props: { label: 'Уведомления на почту', name: '', checked: true, disabled: false },
        fields: [
            { key: 'label', label: 'Подпись', type: 'text' },
            { key: 'name', label: 'Имя поля (name)', type: 'text' },
            { key: 'checked', label: 'Включён', type: 'checkbox' },
            { key: 'disabled', label: 'Неактивен', type: 'checkbox' },
        ],
        render: (p) => `<label class="check check--switch"><input class="switch" type="checkbox" role="switch"${p.name ? ` name="${esc(p.name)}"` : ''}${p.checked ? ' checked' : ''}${p.disabled ? ' disabled' : ''}>${esc(p.label)}</label>`,
    });

    def('segmented', {
        name: 'Сегменты', group: 'Формы', icon: 'grid',
        props: { legend: 'Период', name: 'period', options: 'День\nНеделя\nМесяц\nГод', checked: 2 },
        fields: [
            { key: 'legend', label: 'Назначение (для скринридера)', type: 'text' },
            { key: 'name', label: 'Имя группы (name)', type: 'text' },
            { key: 'options', label: 'Варианты', type: 'lines' },
            { key: 'checked', label: 'Выбран вариант №', type: 'number' },
        ],
        render: (p, ctx) => {
            const name = esc(p.name || ctx.uid('seg'));
            const items = lines(p.options).map((o, i) => `<label class="segmented__item"><input type="radio" name="${name}" value="${esc(o)}"${i + 1 === Number(p.checked) ? ' checked' : ''}>${esc(o)}</label>`).join('');
            return `<fieldset class="segmented"><legend class="visually-hidden">${esc(p.legend)}</legend>${items}</fieldset>`;
        },
    });

    def('slider', {
        name: 'Ползунок', group: 'Формы', icon: 'minus',
        props: { label: 'Диапазон', min: 0, max: 100, from: 20, to: 70, range: false },
        fields: [
            { key: 'label', label: 'Подпись', type: 'text' },
            { key: 'min', label: 'Минимум', type: 'number' },
            { key: 'max', label: 'Максимум', type: 'number' },
            { key: 'range', label: 'Диапазон (два ползунка)', type: 'checkbox' },
            { key: 'from', label: 'Значение / от', type: 'number' },
            { key: 'to', label: 'до', type: 'number' },
        ],
        render: (p, ctx) => {
            const id = ctx.uid('sl');
            const base = `type="range" min="${Number(p.min)}" max="${Number(p.max)}"`;
            const inputs = p.range
                ? `<input class="slider__input" ${base} value="${Number(p.from)}" aria-label="От"><input class="slider__input" ${base} value="${Number(p.to)}" aria-label="До">`
                : `<input class="slider__input" id="${id}" ${base} value="${Number(p.from)}">`;
            const value = p.range ? `${Number(p.from)} – ${Number(p.to)}` : Number(p.from);
            return `<div class="slider" data-slider><div class="slider__header"><label class="slider__label field__label"${p.range ? '' : ` for="${id}"`}>${esc(p.label)}</label><output class="slider__value">${value}</output></div><div class="slider__track">${inputs}</div></div>`;
        },
    });

    def('dropzone', {
        name: 'Загрузка файлов', group: 'Формы', icon: 'upload',
        props: { hint: 'PDF, DOCX, XLSX — до 10 МБ', accept: '.pdf,.docx,.xlsx', multiple: true, list: true },
        fields: [
            { key: 'hint', label: 'Подсказка', type: 'text' },
            { key: 'accept', label: 'Типы файлов (accept)', type: 'text' },
            { key: 'multiple', label: 'Несколько файлов', type: 'checkbox' },
            { key: 'list', label: 'Показывать список загруженных', type: 'checkbox' },
        ],
        render: (p, ctx) => {
            const listId = ctx.uid('files');
            return `<label class="dropzone"${p.list ? ` data-dropzone="${listId}"` : ' data-dropzone'}><input class="visually-hidden" type="file"${p.multiple ? ' multiple' : ''}${p.accept ? ` accept="${esc(p.accept)}"` : ''}><span class="dropzone__icon">${ic('upload', 24)}</span><span class="dropzone__title">Перетащите файл сюда или <b>выберите</b></span><span class="dropzone__hint">${esc(p.hint)}</span></label>${p.list ? `<div class="layout layout--gap-8" id="${listId}"></div>` : ''}`;
        },
    });

    /* ======================= Индикаторы ======================= */

    def('badge', {
        name: 'Бейдж', group: 'Индикаторы', icon: 'check-circle',
        props: { text: 'Активно', color: 'success', solid: false, dot: true },
        fields: [
            { key: 'text', label: 'Текст', type: 'text' },
            { key: 'color', label: 'Цвет', type: 'select', options: STATUS },
            { key: 'solid', label: 'Заливка (Solid)', type: 'checkbox' },
            { key: 'dot', label: 'Точка-индикатор', type: 'checkbox' },
        ],
        render: (p) => `<span class="badge${p.color ? ` badge--${p.color}` : ''}${p.solid ? ' badge--solid' : ''}">${p.dot ? '<span class="badge__dot"></span>' : ''}${esc(p.text)}</span>`,
    });

    def('tags', {
        name: 'Теги', group: 'Индикаторы', icon: 'x',
        props: { items: 'Финансы\nБухгалтерия\nСервисы', removable: true },
        fields: [
            { key: 'items', label: 'Теги', type: 'lines' },
            { key: 'removable', label: 'С крестиком удаления', type: 'checkbox' },
        ],
        render: (p) => `<div class="layout layout--inline layout--gap-8">${lines(p.items).map((t) => `<span class="tag">${esc(t)}${p.removable ? `<button type="button" class="tag__remove" data-dismiss aria-label="Удалить «${esc(t)}»">${ic('x', 14)}</button>` : ''}</span>`).join('')}</div>`,
    });

    def('user', {
        name: 'Пользователь', group: 'Индикаторы', icon: 'user',
        props: { name: 'Steven Robertson', initials: 'SR', size: '40', caption: 'Владелец приложения' },
        fields: [
            { key: 'name', label: 'Имя', type: 'text' },
            { key: 'initials', label: 'Инициалы', type: 'text' },
            { key: 'caption', label: 'Подпись', type: 'text' },
            { key: 'size', label: 'Размер аватара', type: 'select', options: opt(['24', '24'], ['32', '32'], ['40', '40'], ['48', '48']) },
        ],
        render: (p) => `<div class="cell-user"><span class="avatar${p.size === '32' ? '' : ` avatar--${p.size}`}" aria-hidden="true">${esc(p.initials)}</span><div class="cell-stack"><span>${esc(p.name)}</span>${p.caption ? `<span>${esc(p.caption)}</span>` : ''}</div></div>`,
    });

    def('progress', {
        name: 'Прогресс', group: 'Индикаторы', icon: 'arrow-up',
        props: { label: 'Загрузка данных', value: 60 },
        fields: [
            { key: 'label', label: 'Подпись', type: 'text' },
            { key: 'value', label: 'Значение, %', type: 'number' },
        ],
        render: (p, ctx) => {
            const v = Math.max(0, Math.min(100, Number(p.value) || 0));
            const id = ctx.uid('pr');
            return `<div class="progress progress--fluid"><div class="progress__header"><span class="progress__label" id="${id}">${esc(p.label)}</span><span class="progress__value">${v}%</span></div><progress class="progress__bar${v === 100 ? ' is-complete' : ''}" max="100" value="${v}" aria-labelledby="${id}">${v} %</progress></div>`;
        },
    });

    def('spinner', {
        name: 'Индикатор загрузки', group: 'Индикаторы', icon: 'clock',
        props: { size: '', label: 'Загрузка' },
        fields: [
            { key: 'size', label: 'Размер', type: 'select', options: opt(['s', 'S · 16'], ['', 'M · 24'], ['l', 'L · 40']) },
            { key: 'label', label: 'Подпись для скринридера', type: 'text' },
        ],
        render: (p) => `<span class="spinner${p.size ? ` spinner--${p.size}` : ''}" role="status" aria-label="${esc(p.label)}"></span>`,
    });

    def('alert', {
        name: 'Сообщение', group: 'Индикаторы', icon: 'info',
        props: { type: 'info', title: 'Обновление портала', text: 'В субботу с 22:00 до 23:00 сервисы будут недоступны.', closable: true },
        fields: [
            { key: 'type', label: 'Тип', type: 'select', options: ALERTS },
            { key: 'title', label: 'Заголовок', type: 'text', hint: 'Пусто — без заголовка' },
            { key: 'text', label: 'Текст', type: 'textarea' },
            { key: 'closable', label: 'Кнопка закрытия', type: 'checkbox' },
        ],
        render: (p) => `<div class="alert${p.type === 'info' ? '' : ` alert--${p.type}`}" role="${p.type === 'danger' ? 'alert' : 'status'}">${ic(ALERT_ICON[p.type])}<div class="alert__body">${p.title ? `<p class="alert__title">${esc(p.title)}</p>` : ''}<p class="alert__text">${esc(p.text)}</p></div>${p.closable ? `<button type="button" class="close-btn" data-dismiss aria-label="Закрыть">${ic('x', 16)}</button>` : ''}</div>`,
    });

    /* ======================= Навигация ======================= */

    def('breadcrumbs', {
        name: 'Хлебные крошки', group: 'Навигация', icon: 'chevron-right',
        props: { items: 'Приложения | #\nФинансы | #\nМониторинг CC', home: true },
        fields: [
            { key: 'items', label: 'Пункты', type: 'lines', hint: '«Текст | ссылка»; последний — текущая страница' },
            { key: 'home', label: 'Иконка «Главная» в начале', type: 'checkbox' },
        ],
        render: (p) => {
            const list = lines(p.items);
            const li = list.map((l, i) => {
                const [t, href = '#'] = parts(l);
                return i === list.length - 1
                    ? `<li><a class="breadcrumbs__link" aria-current="page">${esc(t)}</a></li>`
                    : `<li><a class="breadcrumbs__link" href="${esc(href)}">${esc(t)}</a></li>`;
            }).join('');
            return `<nav class="breadcrumbs" aria-label="Хлебные крошки"><ol>${p.home ? `<li><a class="breadcrumbs__link" href="/" aria-label="Главная">${ic('home', 16)}</a></li>` : ''}${li}</ol></nav>`;
        },
    });

    def('tabs', {
        name: 'Вкладки', group: 'Навигация', icon: 'menu',
        props: { items: 'Избранное | Карточки избранных приложений.\nПриложения | Каталог приложений.\nДоступы | Выданные доступы и заявки.', active: 1 },
        fields: [
            { key: 'items', label: 'Вкладки', type: 'lines', hint: '«Название | текст панели»' },
            { key: 'active', label: 'Активная вкладка №', type: 'number' },
        ],
        render: (p, ctx) => {
            const list = lines(p.items).map(parts);
            const act = Math.min(Math.max(1, Number(p.active) || 1), list.length) - 1;
            const tabs = list.map(([t], i) => `<button type="button" class="tab" role="tab" id="${ctx.uid(`tab${i}`)}" aria-controls="${ctx.uid(`panel${i}`)}" aria-selected="${i === act}"${i === act ? '' : ' tabindex="-1"'}>${esc(t)}</button>`).join('');
            const panels = list.map(([, text = ''], i) => `<div class="tab-panel text-body-m" role="tabpanel" id="${ctx.uid(`panel${i}`)}" aria-labelledby="${ctx.uid(`tab${i}`)}" tabindex="0"${i === act ? '' : ' hidden'}>${esc(text)}</div>`).join('');
            return `<div class="layout layout--gap-16"><div class="tabs" role="tablist" data-tabs>${tabs}</div>${panels}</div>`;
        },
    });

    def('pagination', {
        name: 'Пагинация', group: 'Навигация', icon: 'more-horizontal',
        props: { pages: 12, perPage: 10, total: 120, summary: true, align: 'end' },
        fields: [
            { key: 'pages', label: 'Страниц', type: 'number' },
            { key: 'perPage', label: 'Записей на странице', type: 'number' },
            { key: 'total', label: 'Всего записей', type: 'number' },
            { key: 'summary', label: 'Подпись «Показано …»', type: 'checkbox' },
            { key: 'align', label: 'Выравнивание', type: 'select', options: opt(['start', 'Слева'], ['center', 'По центру'], ['end', 'Справа']) },
        ],
        render: (p) => {
            const pages = Math.max(1, Number(p.pages) || 1);
            const nums = (pages <= 6 ? Array.from({ length: pages }, (_, i) => i + 1) : [1, 2, 3, '…', pages])
                .map((n) => (n === '…'
                    ? '<li><span class="page-item page-item--ellipsis" aria-hidden="true">…</span></li>'
                    : `<li><button type="button" class="page-item"${n === 1 ? ' aria-current="page"' : ''} aria-label="Страница ${n}">${n}</button></li>`)).join('');
            const align = p.align === 'start' ? '' : ` pagination--${p.align}`;
            return `<nav class="pagination${align}" aria-label="Страницы" data-pagination data-pages="${pages}" data-per-page="${Number(p.perPage)}" data-total="${Number(p.total)}">${p.summary ? `<span class="pagination__summary">Показано 1–${Math.min(Number(p.perPage), Number(p.total))} из ${Number(p.total)}</span>` : ''}<ul><li><button type="button" class="page-item page-item--nav" aria-label="Предыдущая страница" disabled>${ic('chevron-left')}</button></li>${nums}<li><button type="button" class="page-item page-item--nav" aria-label="Следующая страница">${ic('chevron-right')}</button></li></ul></nav>`;
        },
    });

    def('stepper', {
        name: 'Шаги', group: 'Навигация', icon: 'check-circle',
        props: { items: 'Приложение | Выбрано\nРоль | Уровень доступа\nПодтверждение | Отправка заявки', current: 2 },
        fields: [
            { key: 'items', label: 'Шаги', type: 'lines', hint: '«Название | описание»' },
            { key: 'current', label: 'Текущий шаг №', type: 'number' },
        ],
        render: (p) => {
            const cur = Number(p.current) || 1;
            const steps = lines(p.items).map(parts).map(([t, d = ''], i) => {
                const n = i + 1;
                const state = n < cur ? 'done' : n === cur ? 'current' : 'upcoming';
                const circle = state === 'done' ? ic('check', 16) : n;
                return `<li class="step step--${state}"${state === 'current' ? ' aria-current="step"' : ''}><span class="step__circle">${circle}</span><span class="step__text"><span class="step__title">${esc(t)}</span>${d ? `<span class="step__description">${esc(d)}</span>` : ''}</span></li>`;
            }).join('');
            return `<ol class="stepper">${steps}</ol>`;
        },
    });

    /* ======================= Контейнеры ======================= */

    def('cardLink', {
        name: 'Карточка-ссылка', group: 'Контейнеры', icon: 'external-link',
        props: { title: 'Data Base CC', href: '#', external: true },
        fields: [
            { key: 'title', label: 'Название', type: 'text' },
            { key: 'href', label: 'Ссылка', type: 'text' },
            { key: 'external', label: 'Внешняя ссылка (новая вкладка)', type: 'checkbox' },
        ],
        render: (p) => `<a class="card card--link" href="${esc(p.href)}"${p.external ? ' target="_blank" rel="noopener"' : ''}><span class="card__title">${esc(p.title)}</span>${ic(p.external ? 'external-link' : 'chevron-right')}</a>`,
    });

    def('card', {
        name: 'Карточка', group: 'Контейнеры', icon: 'grid',
        props: { icon: 'grid', title: 'Data Base CC', text: 'Хранилище данных контакт-центра: выгрузки, отчёты и справочники для аналитиков.', primary: 'Подробнее', link: 'Открыть', href: '#' },
        fields: [
            { key: 'icon', label: 'Иконка', type: 'select', options: icons },
            { key: 'title', label: 'Заголовок', type: 'text' },
            { key: 'text', label: 'Текст', type: 'textarea' },
            { key: 'primary', label: 'Кнопка', type: 'text', hint: 'Пусто — без кнопки' },
            { key: 'link', label: 'Ссылка', type: 'text', hint: 'Пусто — без ссылки' },
            { key: 'href', label: 'Адрес ссылки', type: 'text' },
        ],
        render: (p) => `<article class="card"><header class="card__header">${p.icon ? `<span class="card__icon">${ic(p.icon)}</span>` : ''}<h4 class="card__title text-h4">${esc(p.title)}</h4></header>${p.text ? `<p class="card__text">${esc(p.text)}</p>` : ''}${p.primary || p.link ? `<footer class="card__footer">${p.primary ? `<button type="button" class="btn btn--secondary">${esc(p.primary)}</button>` : ''}${p.link ? `<a class="btn btn--link" href="${esc(p.href)}">${ic('external-link')}${esc(p.link)}</a>` : ''}</footer>` : ''}</article>`,
    });

    def('accordion', {
        name: 'Аккордеон', group: 'Контейнеры', icon: 'chevron-down',
        props: { items: 'Как запросить доступ к приложению? | Откройте «Приложения», выберите нужное и нажмите «Запросить доступ».\nГде посмотреть статус заявки? | Все заявки собраны в разделе «Доступы».', exclusive: true, firstOpen: true },
        fields: [
            { key: 'items', label: 'Пункты', type: 'lines', hint: '«Вопрос | ответ»' },
            { key: 'exclusive', label: 'Открыт только один пункт', type: 'checkbox' },
            { key: 'firstOpen', label: 'Первый пункт раскрыт', type: 'checkbox' },
        ],
        render: (p, ctx) => {
            const name = p.exclusive ? ` name="${ctx.uid('acc')}"` : '';
            return `<div>${lines(p.items).map(parts).map(([q, a = ''], i) => `<details class="accordion"${name}${p.firstOpen && i === 0 ? ' open' : ''}><summary class="accordion__header">${esc(q)}${ic('chevron-down')}</summary><p class="accordion__body">${esc(a)}</p></details>`).join('')}</div>`;
        },
    });

    def('table', {
        name: 'Таблица', group: 'Контейнеры', icon: 'filter',
        props: {
            title: 'Приложения', toolbar: true, selectable: true, actions: true, pagination: true,
            columns: 'Приложение\nВладелец\nСтатус\nОбновлено',
            rows: 'Data Base CC | Никита Иванов | Активно | 17.11.2026\nМониторинг CC | Ольга Смирнова | На проверке | 15.11.2026\nОпросы | Анна Петрова | Черновик | 09.11.2026',
        },
        fields: [
            { key: 'title', label: 'Заголовок', type: 'text' },
            { key: 'toolbar', label: 'Панель: поиск и «Добавить»', type: 'checkbox' },
            { key: 'columns', label: 'Колонки', type: 'lines', hint: 'По одной в строке. Колонка «Статус» рисуется бейджами' },
            { key: 'rows', label: 'Строки', type: 'lines', hint: 'Значения через «|»' },
            { key: 'selectable', label: 'Выбор строк (чекбоксы)', type: 'checkbox' },
            { key: 'actions', label: 'Кнопки действий в строке', type: 'checkbox' },
            { key: 'pagination', label: 'Пагинация', type: 'checkbox' },
        ],
        render: (p) => {
            const cols = lines(p.columns);
            const statusCol = cols.findIndex((c) => /статус/i.test(c));
            const BADGE = { 'активно': 'success', 'на проверке': 'warning', 'в работе': 'info', 'отклонено': 'danger' };
            const head = `${p.selectable ? '<th class="table__check" scope="col"><input class="checkbox table__select" type="checkbox" aria-label="Выбрать все строки"></th>' : ''}${cols.map((c) => `<th scope="col">${esc(c)}</th>`).join('')}${p.actions ? '<th class="table__actions" scope="col"><span class="visually-hidden">Действия</span></th>' : ''}`;
            const body = lines(p.rows).map((r) => {
                const cells = parts(r);
                const tds = cols.map((_, i) => {
                    const v = cells[i] ?? '';
                    if (i === statusCol && v) {
                        const color = BADGE[v.toLowerCase()];
                        return `<td><span class="badge${color ? ` badge--${color}` : ''}">${esc(v)}</span></td>`;
                    }
                    return `<td>${esc(v)}</td>`;
                }).join('');
                return `<tr>${p.selectable ? `<td class="table__check"><input class="checkbox table__select" type="checkbox" aria-label="Выбрать «${esc(cells[0] || '')}»"></td>` : ''}${tds}${p.actions ? `<td class="table__actions"><div><button type="button" class="btn btn--ghost btn--icon btn--s" aria-label="Редактировать" data-tooltip="Редактировать">${ic('edit', 16)}</button><button type="button" class="btn btn--ghost btn--icon btn--s" aria-label="Ещё действия" data-tooltip="Ещё">${ic('more-horizontal', 16)}</button></div></td>` : ''}</tr>`;
            }).join('');
            const toolbar = p.toolbar || p.title
                ? `<div class="table-toolbar"><h4 class="table-toolbar__title text-h4">${esc(p.title)}</h4>${p.toolbar ? `<div class="field search table-toolbar__search" data-search><div class="field__control">${ic('search')}<input class="field__input" type="search" placeholder="Введите запрос" aria-label="Поиск по таблице"><button type="button" class="field__action" data-clear aria-label="Очистить">${ic('x')}</button></div></div><button type="button" class="btn btn--primary">${ic('plus')}Добавить</button>` : ''}</div>`
                : '';
            const footer = p.pagination
                ? `<div class="table-footer">${C.pagination.render({ pages: 12, perPage: 10, total: 120, summary: true, align: 'end' })}</div>`
                : '';
            return `<div class="table-card">${toolbar}<div class="table-scroll"><table class="table" data-table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>${footer}</div>`;
        },
    });

    def('empty', {
        name: 'Пустое состояние', group: 'Контейнеры', icon: 'star',
        props: { icon: 'star', title: 'В избранном пока пусто', text: 'Отметьте звёздочкой приложения, которыми пользуетесь чаще всего — они появятся здесь.', action: 'Перейти к приложениям', href: '#' },
        fields: [
            { key: 'icon', label: 'Иконка', type: 'select', options: icons },
            { key: 'title', label: 'Заголовок', type: 'text' },
            { key: 'text', label: 'Текст', type: 'textarea' },
            { key: 'action', label: 'Кнопка', type: 'text', hint: 'Пусто — без кнопки' },
            { key: 'href', label: 'Ссылка кнопки', type: 'text' },
        ],
        render: (p) => `<div class="empty-state">${p.icon ? `<span class="empty-state__icon">${ic(p.icon, 28)}</span>` : ''}<h4 class="empty-state__title text-h4">${esc(p.title)}</h4><p class="empty-state__text">${esc(p.text)}</p>${p.action ? `<a class="btn btn--secondary" href="${esc(p.href)}">${esc(p.action)}</a>` : ''}</div>`,
    });

    def('modal', {
        name: 'Модальное окно', group: 'Контейнеры', icon: 'alert-triangle',
        props: { button: 'Удалить приложение', variant: 'danger', title: 'Удалить приложение?', text: '«Реестр изменений» исчезнет из каталога у всех пользователей. Действие нельзя отменить.', confirm: 'Удалить', danger: true },
        fields: [
            { key: 'button', label: 'Кнопка, открывающая окно', type: 'text' },
            { key: 'variant', label: 'Вариант кнопки', type: 'select', options: VARIANTS },
            { key: 'title', label: 'Заголовок окна', type: 'text' },
            { key: 'text', label: 'Текст', type: 'textarea' },
            { key: 'confirm', label: 'Кнопка подтверждения', type: 'text' },
            { key: 'danger', label: 'Опасное действие (красное)', type: 'checkbox' },
        ],
        render: (p, ctx) => {
            const id = ctx.uid('dlg');
            return `<button type="button" class="btn btn--${p.variant}" data-modal-open="${id}">${esc(p.button)}</button><dialog class="modal" id="${id}" aria-labelledby="${id}-title"${p.danger ? ' role="alertdialog"' : ''}><form method="dialog"><header class="modal__header">${p.danger ? `<span class="modal__icon">${ic('trash')}</span>` : ''}<h3 class="modal__title text-h3" id="${id}-title">${esc(p.title)}</h3><button type="submit" class="btn btn--ghost btn--icon btn--s" value="cancel" aria-label="Закрыть">${ic('x', 16)}</button></header><div class="modal__body"><p>${esc(p.text)}</p></div><footer class="modal__footer"><button type="submit" class="btn btn--secondary" value="cancel" autofocus>Отмена</button><button type="submit" class="btn btn--${p.danger ? 'danger' : 'primary'}" value="confirm">${esc(p.confirm)}</button></footer></form></dialog>`;
        },
    });

    window.MagicBuilderComponents = {
        list: C,
        setIcons(names) { iconOptions = [ICON_NONE, ...names.map((n) => ({ value: n, label: n }))]; },
        esc,
        icon: ic,
    };
})();
