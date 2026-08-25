/* ============================================================
   Magic 2.0 — интерактив (vanilla JS, ES2020)

   ВАЖНО ПРО НАВИГАЦИЮ.
   Разметку навигации — карточки «Избранного», список «Закреплённые»,
   каталог приложений — целиком отдаёт сервер. Этот скрипт её НЕ строит
   и не перерисовывает: он лишь переключает видимость уже отрисованных
   элементов по атрибутам data-fav-key / data-fav-item. Поэтому серверную
   разметку он не затирает и в боевой версии мешать не будет.

   Что делает скрипт:
   • бургер — сворачивает и разворачивает сайдбар (Desktop-9 ⇄ 10/11);
   • переключает разделы «Избранное» / «Приложения» / приложение;
   • звёзды — показывают и прячут соответствующие карточки «Избранного»
     (в боевой версии на их месте будет запрос к серверу, см. ниже);
   • раскрывает карточки-секции и списки «Ещё/Скрыть»;
   • меню пользователя с выходом;
   • фильтрует пункты меню по строке поиска.

   Обёртка — IIFE, а не <script type="module">: модули требуют CORS
   и не работают при открытии файла по file:// (демо-сборка должна
   запускаться двойным кликом, без сервера).
   ============================================================ */
(() => {
    'use strict';

    const STORAGE_KEY = 'magic.state.v4';

    // Раздел, которому «принадлежит» страница. На странице приложения это
    // 'app': просмотр разделов через сайдбар считается временным, и когда
    // сайдбар сворачивают, открытое приложение возвращается на место.
    const BASE_VIEW = document.body.dataset.initialView === 'app' ? 'app' : null;

    /* ------------------------------------------------------------
       Состояние — только интерфейсное: какой раздел открыт и свёрнут ли
       сайдбар. Содержимое навигации здесь не хранится и не переживает
       перезагрузку: после неё показывается то, что отдал сервер.
       ------------------------------------------------------------ */

    let state = { view: 'favorites', sidebarCollapsed: false };

    try {
        const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? 'null');
        if (saved) { state = { ...state, ...saved }; }
    } catch { /* sessionStorage может быть недоступен */ }

    const persist = () => {
        try {
            sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        } catch { /* no-op */ }
    };

    /* ------------------------------------------------------------
       Звёзды и видимость «Избранного»

       Правило то же, что на сервере:
         звезда у КАТЕГОРИИ  → показываем её карточку-секцию,
                                внутри — отмеченные приложения;
         звезда у ПРИЛОЖЕНИЯ → показываем отдельную карточку,
                                если его категория не отмечена.

       В боевой версии этот блок заменяется запросом к бэкенду
       (добавить/убрать из избранного) — разметку по-прежнему
       возвращает сервер.
       ------------------------------------------------------------ */

    const isOn = (el) => Boolean(el?.classList.contains('star-btn--active'));

    const show = (selector, visible) => {
        document.querySelectorAll(selector).forEach((el) => { el.hidden = !visible; });
    };

    const syncFavorites = () => {
        // категории
        document.querySelectorAll('[data-star-cat]').forEach((btn) => {
            show(`[data-fav-key="cat:${btn.dataset.starCat}"]`, isOn(btn));
        });

        // приложения
        document.querySelectorAll('[data-star-app]').forEach((btn) => {
            const key = btn.dataset.starApp;
            const [catId] = key.split(':');
            const catOn = isOn(document.querySelector(`[data-star-cat="${catId}"]`));

            // отдельная карточка — когда категория не отмечена
            show(`[data-fav-key="${key}"]`, isOn(btn) && !catOn);
            // пункт внутри карточки категории — когда отмечена
            show(`[data-fav-item="${key}"]`, isOn(btn) && catOn);
        });
    };

    document.querySelectorAll('[data-star-cat], [data-star-app]').forEach((btn) => {
        btn.addEventListener('click', () => {
            btn.classList.toggle('star-btn--active');
            syncFavorites();
        });
    });

    /* ------------------------------------------------------------
       Переключение разделов: «Избранное» ⇄ «Приложения» ⇄ приложение
       ------------------------------------------------------------ */

    const applyView = () => {
        document.querySelectorAll('[data-view-panel]').forEach((panel) => {
            panel.hidden = panel.dataset.viewPanel !== state.view;
        });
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

    document.querySelectorAll('[data-view-link]').forEach((link) => {
        link.addEventListener('click', (event) => {
            event.preventDefault();
            setView(link.dataset.viewLink);
        });
    });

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
       Раскрытие карточек-секций «Избранного»
       ------------------------------------------------------------ */

    document.querySelectorAll('[data-fav-toggle]').forEach((toggle) => {
        toggle.addEventListener('click', () => {
            const card = toggle.closest('.fav-card');
            const open = card.classList.toggle('fav-card--open');
            toggle.setAttribute('aria-expanded', String(open));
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
            // отмечаем несовпадения отдельным классом, чтобы не спорить
            // с атрибутом hidden, которым управляет видимость «Избранного»
            item.classList.toggle('is-filtered-out',
                query !== '' && !item.textContent.toLowerCase().includes(query));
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

        document.addEventListener('click', (event) => {
            if (!popover.hidden && !userMenu.contains(event.target)) { setMenu(false); }
        });
        document.addEventListener('keydown', (event) => {
            if (event.key === 'Escape' && !popover.hidden) {
                setMenu(false);
                toggle.focus();
            }
        });

        // Выход: сбрасываем интерфейсное состояние и уходим на страницу входа
        userMenu.querySelector('[data-logout]')?.addEventListener('click', (event) => {
            try { sessionStorage.removeItem(STORAGE_KEY); } catch { /* no-op */ }
            window.location.href = event.currentTarget.dataset.logout;
        });
    }

    /* ------------------------------------------------------------
       Раздел с приложением: название из адреса (?app=Magic%20Desk).
       В боевой версии заголовок отдаёт сервер — подстановка срабатывает
       только при наличии параметра.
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

    applySidebar();
    applyView();
    // выравниваем видимость карточек по звёздам, отрисованным сервером
    syncFavorites();
})();
