/**
 * SRA Signal Conversation.
 *
 * A client-side contact composer. It never sends a message: it prepares an
 * encoded mailto draft from the real profile address and lets the visitor copy
 * the address or the draft if their mail application does not open.
 */

type IntentButton = HTMLButtonElement & {
  dataset: DOMStringMap & {
    signalIntent?: string;
    signalLabel?: string;
    signalSubject?: string;
    signalReply?: string;
  };
};

const root = document.querySelector<HTMLElement>("[data-signal-conversation]");

if (root) {
  const email = root.dataset.signalEmail?.trim() ?? "";
  const intents = Array.from(root.querySelectorAll<IntentButton>("[data-signal-intent]"));
  const intentGroup = root.querySelector<HTMLElement>(".signal-intents");
  const replyWrap = root.querySelector<HTMLElement>("[data-signal-reply]");
  const replyCopy = root.querySelector<HTMLElement>("[data-signal-reply-copy]");
  const message = root.querySelector<HTMLTextAreaElement>("[data-signal-message]");
  const prepare = root.querySelector<HTMLButtonElement>("[data-signal-prepare]");
  const copyDraft = root.querySelector<HTMLButtonElement>("[data-signal-copy]");
  const copyDraftText = root.querySelector<HTMLElement>("[data-signal-copy-text]");
  const draftOutput = root.querySelector<HTMLElement>("[data-signal-draft]");
  const subjectLabel = root.querySelector<HTMLElement>("[data-signal-subject-label]");
  const status = root.querySelector<HTMLElement>("[data-signal-status]");
  const counter = root.querySelector<HTMLElement>("[data-signal-counter]");

  if (intents.length > 0 && message && draftOutput) {
    const maxLength = message.maxLength > 0 ? message.maxLength : 1200;
    let currentIntent: IntentButton | null = null;
    let copyTimer = 0;

    const announce = (text: string): void => {
      if (status) status.textContent = text;
    };

    const draftFor = (intent: IntentButton): { subject: string; body: string; mailto: string } => {
      const label = intent.dataset.signalLabel ?? "Signal";
      const subject = `SRA Signal — ${intent.dataset.signalSubject ?? label}`;
      const typed = message.value.trim();
      const body = [
        "Hi Sayid,",
        "",
        `Channel: ${label}`,
        typed || "No additional context provided.",
        "",
        "Prepared via the SRA Signal Deck.",
      ].join("\n");
      const mailto = `mailto:${email}?subject=${encodeURIComponent(
        subject,
      )}&body=${encodeURIComponent(body)}`;
      return { subject, body, mailto };
    };

    const updateCounter = (): void => {
      if (counter) counter.textContent = `${message.value.length} / ${maxLength}`;
    };

    const renderDraft = (): void => {
      updateCounter();
      if (!currentIntent) {
        draftOutput.textContent = "No channel selected. The email draft will appear here.";
        if (subjectLabel) subjectLabel.textContent = "No channel selected";
        if (prepare) prepare.disabled = true;
        if (copyDraft) copyDraft.disabled = true;
        return;
      }

      const draft = draftFor(currentIntent);
      const readout = [
        `To: ${email || "address not recorded"}`,
        `Subject: ${draft.subject}`,
        "",
        draft.body,
      ].join("\n");
      draftOutput.textContent = readout;
      if (subjectLabel) subjectLabel.textContent = draft.subject;
      if (prepare) prepare.disabled = !email;
      if (copyDraft) copyDraft.disabled = false;
    };

    const selectIntent = (intent: IntentButton): void => {
      currentIntent = intent;
      root.dataset.state = "selected";
      for (const candidate of intents) {
        candidate.setAttribute("aria-pressed", String(candidate === intent));
      }

      if (replyCopy) {
        replyCopy.textContent = intent.dataset.signalReply ?? "Channel selected.";
      }
      if (replyWrap && document.documentElement.dataset.motion !== "calm") {
        replyWrap.removeAttribute("data-fresh");
        void replyWrap.offsetWidth;
        replyWrap.setAttribute("data-fresh", "true");
      }

      message.disabled = false;
      message.placeholder = intent.dataset.signalPlaceholder ?? "Add optional context…";
      renderDraft();
      announce(`${intent.dataset.signalLabel ?? "Channel"} selected. The draft is ready to edit.`);
    };

    const settleCopy = (ok: boolean): void => {
      if (copyDraftText) copyDraftText.textContent = ok ? "Draft copied" : "Copy failed";
      window.clearTimeout(copyTimer);
      copyTimer = window.setTimeout(() => {
        if (copyDraftText) copyDraftText.textContent = "Copy draft";
      }, 2600);
    };

    for (const intent of intents) {
      intent.addEventListener("click", () => selectIntent(intent));
    }

    intentGroup?.addEventListener("keydown", (event) => {
      const focused = document.activeElement;
      const index = intents.indexOf(focused as IntentButton);
      if (index < 0) return;
      let next = -1;
      if (event.key === "ArrowRight" || event.key === "ArrowDown") {
        next = (index + 1) % intents.length;
      } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
        next = (index - 1 + intents.length) % intents.length;
      } else if (event.key === "Home") {
        next = 0;
      } else if (event.key === "End") {
        next = intents.length - 1;
      }
      if (next < 0) return;
      event.preventDefault();
      intents[next]?.focus();
    });

    message.addEventListener("input", renderDraft);

    prepare?.addEventListener("click", () => {
      if (!currentIntent || !email) return;
      const draft = draftFor(currentIntent);
      prepare.setAttribute("data-prepared", "true");
      announce("Email draft prepared in your mail application. Nothing has been sent from this page.");
      window.location.href = draft.mailto;
    });

    copyDraft?.addEventListener("click", () => {
      if (!currentIntent) return;
      const draft = draftFor(currentIntent);
      const text = `To: ${email}\nSubject: ${draft.subject}\n\n${draft.body}`;
      if (navigator.clipboard?.writeText) {
        navigator.clipboard
          .writeText(text)
          .then(() => {
            settleCopy(true);
            announce("Draft copied. Paste it into your email application when ready.");
          })
          .catch(() => {
            settleCopy(false);
            announce("Could not copy automatically. Select the draft readout to copy it.");
          });
      } else {
        settleCopy(false);
        announce("Could not copy automatically. Select the draft readout to copy it.");
      }
    });

    renderDraft();
  }
}

export {};
