/* ============================================================
   Magic 2.0 — экран авторизации (vanilla JS, ES2020)

   Всё в этом файле ДОБАВЛЕНО СВЕРХ МАКЕТА — дизайнер нарисовал
   только состояние покоя:
   • кнопка-глаз показывает и скрывает пароль;
   • проверка на пустые поля перед отправкой формы;
   • подсветка ошибки снимается, как только в поле начали печатать.

   Обёртка — IIFE, а не <script type="module">: модули требуют CORS
   и не работают при открытии файла по file:// (демо-сборка должна
   запускаться двойным кликом, без сервера).
   ============================================================ */
(() => {
    'use strict';

    /* --- Показать / скрыть пароль --- */
    document.querySelectorAll('[data-reveal]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const input = btn.closest('.field__control')?.querySelector('.field__input');
            if (!input) { return; }

            const shown = input.type === 'text';
            input.type = shown ? 'password' : 'text';
            btn.setAttribute('aria-pressed', String(!shown));
            btn.setAttribute('aria-label', shown ? 'Показать пароль' : 'Скрыть пароль');
            input.focus();
        });
    });

    /* --- Проверка заполнения --- */
    const form = document.querySelector('[data-auth-form]');
    if (!form) { return; }

    const setError = (field, hasError) => {
        field.classList.toggle('field--error', hasError);
        const input = field.querySelector('.field__input');
        input?.setAttribute('aria-invalid', String(hasError));
    };

    form.addEventListener('submit', (event) => {
        const fields = [...form.querySelectorAll('[data-field]')];
        let firstEmpty = null;

        for (const field of fields) {
            const input = field.querySelector('.field__input');
            const empty = !input.value.trim();
            setError(field, empty);
            if (empty && !firstEmpty) { firstEmpty = input; }
        }

        if (firstEmpty) {
            // Пока нет backend — не отправляем форму с пустыми полями
            event.preventDefault();
            firstEmpty.focus();
            return;
        }

        // Только для демо-сборки без сервера: если у формы задан
        // data-demo-redirect, вместо отправки открываем указанную страницу.
        // В Laravel-версии атрибута нет, и форма отправляется как обычно.
        const demoRedirect = form.dataset.demoRedirect;
        if (demoRedirect) {
            event.preventDefault();
            window.location.href = demoRedirect;
        }
    });

    // Подсветка снимается при первом же вводе
    form.querySelectorAll('.field__input').forEach((input) => {
        input.addEventListener('input', () => {
            const field = input.closest('[data-field]');
            if (field?.classList.contains('field--error') && input.value.trim()) {
                setError(field, false);
            }
        });
    });
})();
