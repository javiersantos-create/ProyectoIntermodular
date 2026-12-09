/* La trivia de espera es independiente del combate; el servidor valida cada respuesta. */
(function (root) {
  root.createWarmupUI = function createWarmupUI(socket, elements) {
    const { panel, category, question, timer, answers, result, next } = elements;
    let generation = 0, interval, currentToken = null;

    function stopTimer() { clearInterval(interval); interval = undefined; }
    function disableAnswers() { [...answers.children].forEach(button => { button.disabled = true; }); }
    function hide() {
      generation++; stopTimer(); currentToken = null; panel.hidden = true;
      category.textContent = ''; question.textContent = ''; timer.textContent = ''; result.textContent = '';
      answers.replaceChildren(); next.hidden = false; next.disabled = false; next.textContent = 'Empezar trivia';
    }
    function show() {
      if (!panel.hidden) return;
      hide(); panel.hidden = false;
    }
    function requestQuestion() {
      if (panel.hidden || next.disabled) return;
      const request = generation;
      stopTimer(); currentToken = null; next.disabled = true;
      category.textContent = ''; question.textContent = ''; timer.textContent = ''; answers.replaceChildren(); result.textContent = 'Preparando pregunta…';
      socket.timeout(5000).emit('warmup:next', (error, response) => {
        if (request !== generation || panel.hidden) return;
        next.disabled = false;
        if (error || !response?.ok) { result.textContent = error ? 'No se pudo obtener la pregunta. Inténtalo de nuevo.' : response?.error || 'No se pudo obtener la pregunta.'; return; }
        const item = response.question;
        currentToken = item.token; next.hidden = true; next.textContent = 'Otra pregunta';
        category.textContent = item.category; question.textContent = item.text; result.textContent = '';
        const end = performance.now() + item.durationMs;
        item.options.forEach((text, index) => {
          const button = document.createElement('button'); button.type = 'button'; button.textContent = `${index + 1}. ${text}`; button.dataset.answer = text;
          button.addEventListener('click', () => {
            if (!currentToken || panel.hidden) return;
            if (performance.now() >= end) { update(); return; }
            const token = currentToken, answerGeneration = generation;
            currentToken = null; stopTimer(); disableAnswers(); button.classList.add('answer-selected'); timer.textContent = ''; result.textContent = 'Comprobando respuesta…';
            socket.timeout(5000).emit('warmup:answer', { token, index }, (answerError, answer) => {
              if (answerGeneration !== generation || panel.hidden) return;
              next.hidden = false;
              if (answerError || !answer?.ok) { result.textContent = answerError ? 'No se pudo confirmar la respuesta. Inténtalo de nuevo.' : answer?.error || 'No se pudo confirmar la respuesta.'; return; }
              if (answer.outcome === 'timeout') { result.textContent = 'Tiempo agotado. Puedes pedir otra pregunta.'; return; }
              [...answers.children].forEach(option => {
                if (option.dataset.answer === answer.correctAnswer) { option.classList.add('answer-correct'); option.setAttribute('aria-label', `${option.textContent}. Respuesta correcta`); }
                else if (option === button) { option.classList.add('answer-incorrect'); option.setAttribute('aria-label', `${option.textContent}. Respuesta incorrecta`); }
              });
              result.textContent = answer.outcome === 'correct' ? '¡Correcto!' : `Incorrecto. Respuesta: ${answer.correctAnswer}.`;
            });
          });
          answers.appendChild(button);
        });
        const update = () => {
          const seconds = Math.max(0, Math.ceil((end - performance.now()) / 1000));
          timer.textContent = `Tiempo: ${seconds} s`;
          if (seconds === 0) { stopTimer(); currentToken = null; disableAnswers(); next.hidden = false; result.textContent = 'Tiempo agotado. Puedes pedir otra pregunta.'; }
        };
        update(); if (currentToken) interval = setInterval(update, 100);
      });
    }
    next.addEventListener('click', requestQuestion);
    return { show, hide };
  };
})(globalThis);
