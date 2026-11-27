# TEKNO Smart Cantieri

## Avvio rapido
Il frontend è `smart-cantieri/index.html`, autonomo rispetto al portale esistente.
Su GitHub Pages, con pubblicazione da main / root, l'indirizzo previsto è:
https://xelum.github.io/Teknoconsulting/smart-cantieri/

Per verificare/abilitare Pages: https://github.com/Xelum/Teknoconsulting/settings/pages
Non modificare la configurazione di un sito esistente senza verificarne l'impatto.

## Versione locale
- Importazione XLSX/XLS/CSV, PDF con testo, DOCX, TXT; XPWE sperimentale.
- L'importazione è basata su regole e richiede conferma dei dati. I PDF scansiti richiedono IA oppure OCR.
- Calcolo ponderato sugli importi oppure sui pesi; somma dei pesi pari a 100.
- Solo una data di fine stimata per cantiere; date per le singole lavorazioni facoltative.
- Backup JSON per aggregare i dati dei colleghi; export Excel e stampa PDF.
- Archivio nel browser. Non è un database condiviso e non è un sistema di autenticazione.
- Le librerie del browser sono caricate da CDN pubbliche; prima dell'uso aziendale verificare la policy IT e preferire dipendenze ospitate/controllate dall'azienda.

## IA diretta (opzionale; non distribuita automaticamente)
Il codice del Worker è in backend/worker.js. Un amministratore può creare un Cloudflare Worker e copiare il codice, oppure usare Wrangler. Impostare nel Worker:
- secret OPENAI_API_KEY: chiave di un progetto API approvato dall'azienda;
- secret TEKNO_ACCESS_TOKEN: token casuale lungo almeno 32 caratteri, distinto dalla chiave API;
- variabile ALLOWED_ORIGIN: https://xelum.github.io (oppure origine aziendale autorizzata);
- variabile OPENAI_MODEL: facoltativa, predefinita gpt-4.1-mini.

Il Worker rifiuta richieste senza token, limita la dimensione dei documenti e non mette la chiave API nel browser. Per una distribuzione aziendale definitiva occorrono autenticazione per utente, limiti di consumo e accessi, gestione del token e valutazione privacy/IT. Non inserire mai segreti nel repository o nel frontend.

Nella schermata Nuovo cantiere, caricare un file, scegliere Analizza con IA, configurare l'URL HTTPS del Worker e il token di accesso del Worker. Il token è tenuto solo in memoria per la sessione. Il sistema richiede una conferma prima di inviare dati all'esterno. I PDF fino a 11 MB vengono inviati direttamente; per gli altri file viene inviato il testo estratto. In alternativa l'assistente ChatGPT consente l'importazione di JSON con copia/incolla, solo quando autorizzato.

Documentazione: https://developers.openai.com/api/docs/guides/file-inputs ; https://developers.cloudflare.com/workers/configuration/secrets/

## Test eseguiti
Sintassi JavaScript verificata. Calcolo ponderato testato: 24.500/50.000 = 49%; pesi 40/60 con avanzamenti 100/50 = 70%. Parser tabellare testato con righe di totale e capitolato privo di prezzi. Non ancora eseguito collaudo browser end-to-end, con documenti reali, o API in produzione.
