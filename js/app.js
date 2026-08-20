/* ============================================================
   Magic 2.0 — интерактив одной страницы (vanilla JS, ES2020)

   Все состояния макета воспроизводятся без перезагрузки:
   • бургер — сворачивает/разворачивает сайдбар (Desktop-9 ⇄ 10/11);
   • «Приложения» / «Избранное» в меню — переключают вид;
   • звёзды — добавляют приложения и категории в «Избранное»;
   • карточки-секции «Избранного» раскрываются в список;
   • «Ещё/Скрыть» — листает длинные списки каталога.

   Правило «Избранного» (одно, без исключений):
   • звезда у КАТЕГОРИИ  → карточка-секция со списком её отмеченных приложений;
   • звезда у ПРИЛОЖЕНИЯ → отдельная карточка-ссылка, если его категория
                            не отмечена; иначе приложение появляется
                            в списке внутри карточки своей категории.

   Источник данных — JSON из <script id="magic-data"> (генерируется
   сервером из того же массива, что рендерит каталог).

   Обёртка — IIFE, а не <script type="module">, сознательно: модули
   требуют CORS и не работают при открытии файла по file:// (демо-сборка
   должна запускаться двойным кликом, без сервера).
   ============================================================ */
(() => {
    'use strict';

    const STORAGE_KEY = 'magic.state.v3';

    /* ------------------------------------------------------------
       Состояние
       ------------------------------------------------------------ */

    const dataEl = document.getElementById('magic-data');
    const categories = dataEl ? JSON.parse(dataEl.textContent) : [];

    let state = {
        view: 'favorites',        // favorites | apps | app
        sidebarCollapsed: false,
        openSections: {},         // catId -> true (раскрытые карточки «Избранного»)
        stars: {},                // catId -> { starred: bool, apps: { idx: bool } }
    };

    // Адрес страницы приложения для ссылок из «Избранного»
    const APP_URL = document.body.dataset.appUrl || '/app';

    // Раздел, которому «принадлежит» страница. На странице приложения это
    // 'app': просмотр разделов через сайдбар считается временным, и когда
    // сайдбар сворачивают, открытое приложение возвращается на место.
    // На странице навигации такого раздела нет — поведение прежнее.
    const BASE_VIEW = document.body.dataset.initialView === 'app' ? 'app' : null;

    try {
        const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? 'null');
        if (saved) { state = { ...state, ...saved }; }
    } catch { /* sessionStorage может быть недоступен */ }

    // Восстановление звёзд из сохранённого состояния
    for (const cat of categories) {
        const saved = state.stars[cat.id];
        if (!saved) { continue; }
        if (typeof saved.starred === 'boolean') { cat.starred = saved.starred; }
        for (const [idx, starred] of Object.entries(saved.apps ?? {})) {
            if (cat.apps[idx]) { cat.apps[idx].starred = starred; }
        }
    }

    const persist = () => {
        state.stars = Object.fromEntries(categories.map((cat) => [
            cat.id,
            {
                starred: Boolean(cat.starred),
                apps: Object.fromEntries(cat.apps.map((app, idx) => [idx, Boolean(app.starred)])),
            },
        ]));
        try {
            sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        } catch { /* no-op */ }
    };

    const findCat = (id) => categories.find((cat) => cat.id === id) ?? null;

    /* ------------------------------------------------------------
       Иконки для динамической разметки (совпадают с Blade-партиалами)
       ------------------------------------------------------------ */

    const ICONS = {
        externalLink: `
            <svg class="icon" width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                <path d="M20 13.5V19C20 19.55 19.55 20 19 20H5C4.45 20 4 19.55 4 19V5C4 4.45 4.45 4 5 4H10.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
                <path d="M14.5 4H20V9.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
                <path d="M20 4L11.5 12.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
            </svg>`,
        chevronRight: `
            <svg class="icon icon--24" width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                <path d="M6 3.5L10.5 8L6 12.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>`,
        point: `
            <svg class="icon" width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                <circle cx="12" cy="12" r="3.6" stroke="currentColor" stroke-width="1.6"/>
            </svg>`,
        starFilled: `
            <svg class="icon" width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                <path d="M12 2.5L14.94 8.45L21.5 9.4L16.75 14.03L17.87 20.57L12 17.48L6.13 20.57L7.25 14.03L2.5 9.4L9.06 8.45L12 2.5Z" fill="currentColor"/>
            </svg>`,
    };

    const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' };
    const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => HTML_ESCAPES[char]);

    /* ------------------------------------------------------------
       «Избранное»: сборка карточек из состояния звёзд
       ------------------------------------------------------------ */

    const collectFavorites = () => {
        const entries = [];

        for (const cat of categories) {
            if (cat.starred) {
                // Отмечена вся категория → карточка-секция с её отмеченными приложениями
                entries.push({
                    type: 'section',
                    catId: cat.id,
                    name: cat.name,
                    items: cat.apps.filter((app) => app.starred).map((app) => app.name),
                    order: cat.favOrder ?? Infinity,
                });
            } else {
                // Категория не отмечена → каждое отмеченное приложение отдельной карточкой
                cat.apps.forEach((app, idx) => {
                    if (!app.starred) { return; }
                    entries.push({
                        type: 'link',
                        key: `${cat.id}:${idx}`,
                        name: app.name,
                        order: app.favOrder ?? Infinity,
                    });
                });
            }
        }

        // стабильная сортировка по favOrder (новые звёзды — в конец)
        return entries
            .map((entry, i) => ({ entry, i }))
            .sort((a, b) => (a.entry.order - b.entry.order) || (a.i - b.i))
            .map(({ entry }) => entry);
    };

    const appLink = (name) => `${APP_URL}?app=${encodeURIComponent(name)}`;

    const favLinkCard = ({ name }) => `
        <a href="${appLink(name)}" class="fav-card">
            <span class="fav-card__head">
                <span class="fav-card__title">${escapeHtml(name)}</span>
                <span class="fav-card__icon">${ICONS.externalLink}</span>
            </span>
        </a>`;

    const favSectionCard = ({ catId, name, items }) => {
        const open = Boolean(state.openSections[catId]);
        const body = items.length
            ? items.map((item) => `
                <a href="${appLink(item)}" class="fav-list-item">
                    <span class="fav-list-item__point">${ICONS.point}</span>
                    <span class="fav-list-item__label">${escapeHtml(item)}</span>
                </a>`).join('')
            : `<p class="fav-card__empty">Нет отмеченных приложений — отметьте их звёздочкой в разделе «Приложения»</p>`;

        return `
            <div class="fav-card fav-card--section${open ? ' fav-card--open' : ''}" data-fav-section="${escapeHtml(catId)}">
                <button type="button" class="fav-card__head" data-fav-toggle aria-expanded="${open}">
                    <span class="fav-card__title">${escapeHtml(name)}</span>
                    <span class="fav-card__chevron">${ICONS.chevronRight}</span>
                </button>
                <div class="fav-card__list">${body}</div>
            </div>`;
    };

    const renderFavorites = () => {
        const grid = document.querySelector('[data-fav-grid]');
        if (!grid) { return; }

        const entries = collectFavorites();

        if (entries.length === 0) {
            grid.innerHTML = `<p class="fav-empty">В избранном пока ничего нет.
                Откройте «Приложения» и отметьте звёздочкой нужные приложения или категории.</p>`;
            return;
        }

        const half = Math.ceil(entries.length / 2);
        const columns = [entries.slice(0, half), entries.slice(half)];

        grid.innerHTML = columns
            .map((column) => `<div class="fav-grid__col">${
                column.map((entry) => entry.type === 'section' ? favSectionCard(entry) : favLinkCard(entry)).join('')
            }</div>`)
            .join('');
    };

    /* ------------------------------------------------------------
       Сайдбар: список «Закреплённые» — то же избранное, компактно
       ------------------------------------------------------------ */

    const renderPinned = () => {
        const list = document.querySelector('[data-pinned-list]');
        if (!list) { return; }

        const entries = collectFavorites();

        if (entries.length === 0) {
            list.innerHTML = `<p class="pinned__empty">Ничего не отмечено</p>`;
            return;
        }

        list.innerHTML = entries.map(({ name }) => `
            <a href="${appLink(name)}" class="pinned-item" data-menu-item>
                <span class="pinned-item__star">${ICONS.starFilled}</span>
                <span class="pinned-item__label">${escapeHtml(name)}</span>
            </a>`).join('');
    };

    /* ------------------------------------------------------------
       Переключение видов: «Избранное» ⇄ «Приложения»
       ------------------------------------------------------------ */

    const applyView = () => {
        document.querySelectorAll('[data-view-panel]').forEach((panel) => {
            panel.hidden = panel.dataset.viewPanel !== state.view;
        });
        // подсветка активного пункта меню
        document.querySelectorAll('.nav-item[data-view-link]').forEach((link) => {
            link.classList.toggle('nav-item--selected', link.dataset.viewLink === state.view);
        });
        history.replaceState?.(null, '', `#${state.view}`);
    };

    const setView = (view) => {
        state.view = view;
        applyView();
        persist();
    };

    function bindViewLink(link) {
        if (link.dataset.viewBound) { return; }
        link.dataset.viewBound = '1';
        link.addEventListener('click', (event) => {
            event.preventDefault();
            setView(link.dataset.viewLink);
        });
    }

    document.querySelectorAll('[data-view-link]').forEach(bindViewLink);

    /* ------------------------------------------------------------
       Сайдбар (бургер): Desktop-9 ⇄ Desktop-10/11
       ------------------------------------------------------------ */

    const applySidebar = () => {
        document.body.classList.toggle('sidebar-collapsed', state.sidebarCollapsed);
    };

    document.querySelectorAll('[data-sidebar-toggle]').forEach((btn) => {
        btn.addEventListener('click', () => {
            state.sidebarCollapsed = !state.sidebarCollapsed;

            // Сворачивая сайдбар на странице приложения, возвращаем само
            // приложение: разделы, которые открывали через меню, были
            // временными. Пример: открыт «Репортер» → бургер → «Избранное»
            // → бургер → снова «Репортер».
            if (state.sidebarCollapsed && BASE_VIEW && state.view !== BASE_VIEW) {
                state.view = BASE_VIEW;
                applyView();
            }

            applySidebar();
            persist();
        });
    });

    /* ------------------------------------------------------------
       Карточки-секции «Избранного» (делегирование: карточки динамические)
       ------------------------------------------------------------ */

    document.addEventListener('click', (event) => {
        const toggle = event.target.closest('[data-fav-toggle]');
        if (!toggle) { return; }

        const card = toggle.closest('.fav-card');
        const open = card.classList.toggle('fav-card--open');
        toggle.setAttribute('aria-expanded', String(open));

        const { favSection } = card.dataset;
        if (favSection) {
            state.openSections[favSection] = open;
            persist();
        }
    });

    /* ------------------------------------------------------------
       Звёзды избранного в каталоге приложений
       ------------------------------------------------------------ */

    const refresh = () => {
        renderFavorites();
        renderPinned();
        persist();
    };

    document.querySelectorAll('[data-star-cat]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const cat = findCat(btn.dataset.starCat);
            if (!cat) { return; }
            cat.starred = !cat.starred;
            btn.classList.toggle('star-btn--active', cat.starred);
            refresh();
        });
    });

    // Ссылка вида "catId:index" → само приложение
    const resolveApp = (ref) => {
        const [catId, idx] = ref.split(':');
        return findCat(catId)?.apps[Number(idx)] ?? null;
    };

    document.querySelectorAll('[data-star-app]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const app = resolveApp(btn.dataset.starApp);
            if (!app) { return; }
            app.starred = !app.starred;
            btn.classList.toggle('star-btn--active', app.starred);
            refresh();
        });
    });

    /* ------------------------------------------------------------
       «Ещё / Скрыть» в каталоге
       ------------------------------------------------------------ */

    document.querySelectorAll('[data-collapse-toggle]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const listing = btn.closest('.app-listing');
            const collapsed = listing.classList.toggle('app-listing--collapsed');
            const label = btn.querySelector('.collapse-btn__label');
            if (label) { label.textContent = collapsed ? 'Ещё' : 'Скрыть'; }
        });
    });

    /* ------------------------------------------------------------
       Поиск по меню в сайдбаре
       ------------------------------------------------------------ */

    const menuSearch = document.querySelector('[data-menu-search]');
    menuSearch?.addEventListener('input', () => {
        const query = menuSearch.value.trim().toLowerCase();
        document.querySelectorAll('[data-menu-item]').forEach((item) => {
            const matches = item.textContent.toLowerCase().includes(query);
            item.style.display = (query === '' || matches) ? '' : 'none';
        });
    });

    /* ------------------------------------------------------------
       Меню пользователя (аватар и ФИО в шапке)
       Макет «Макет №1 — меню пользователя открыто (клик)»
       ------------------------------------------------------------ */

    const userMenu = document.querySelector('[data-user-menu]');
    if (userMenu) {
        const toggle = userMenu.querySelector('[data-user-toggle]');
        const popover = userMenu.querySelector('[data-user-popover]');

        const setMenu = (open) => {
            popover.hidden = !open;
            toggle.setAttribute('aria-expanded', String(open));
            userMenu.classList.toggle('user--open', open);
        };

        toggle.addEventListener('click', (event) => {
            event.stopPropagation();
            setMenu(popover.hidden);
        });

        // закрытие по клику мимо меню и по Esc
        document.addEventListener('click', (event) => {
            if (!popover.hidden && !userMenu.contains(event.target)) { setMenu(false); }
        });
        document.addEventListener('keydown', (event) => {
            if (event.key === 'Escape' && !popover.hidden) {
                setMenu(false);
                toggle.focus();
            }
        });

        // Выход: сбрасываем состояние сессии и уходим на страницу входа
        userMenu.querySelector('[data-logout]')?.addEventListener('click', (event) => {
            const target = event.currentTarget.dataset.logout;
            try { sessionStorage.removeItem(STORAGE_KEY); } catch { /* no-op */ }
            window.location.href = target;
        });
    }

    /* ------------------------------------------------------------
       Раздел с приложением: подставляем название из адреса
       (?app=Magic%20Desk — ссылки из каталога и «Избранного»)
       ------------------------------------------------------------ */

    const appTitle = document.querySelector('[data-app-title]');
    if (appTitle) {
        const name = new URLSearchParams(location.search).get('app');
        if (name) { appTitle.textContent = name; }
    }

    /* ------------------------------------------------------------
       Инициализация
       ------------------------------------------------------------ */

    // Страница приложения открывается на своём разделе со скрытым сайдбаром
    // независимо от сохранённого состояния (data-force-initial на <body>).
    const { initialView, initialSidebar, forceInitial } = document.body.dataset;
    if (forceInitial !== undefined) {
        state.view = initialView || 'favorites';
        state.sidebarCollapsed = initialSidebar === 'collapsed';
    }

    if (['#apps', '#favorites', '#app'].includes(location.hash)) {
        state.view = location.hash.slice(1);
    }

    // Синхронизация звёзд каталога с восстановленным состоянием
    document.querySelectorAll('[data-star-cat]').forEach((btn) => {
        const cat = findCat(btn.dataset.starCat);
        if (cat) { btn.classList.toggle('star-btn--active', Boolean(cat.starred)); }
    });
    document.querySelectorAll('[data-star-app]').forEach((btn) => {
        const app = resolveApp(btn.dataset.starApp);
        if (app) { btn.classList.toggle('star-btn--active', Boolean(app.starred)); }
    });

    applySidebar();
    applyView();
    renderFavorites();
    renderPinned();
})();
