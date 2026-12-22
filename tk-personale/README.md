# TK Personale — ferie e permessi
Portale separato dal gestionale di Tekno Consulting. Il dipendente accede direttamente al proprio ambiente: nessun collegamento a commesse, costi, cantieri, magazzino o altre dashboard. L'amministratore del personale ha un'area dedicata per le approvazioni e il calendario.

## Aggiornamento — deleghe sospese
Le deleghe sono sospese sia nell’interfaccia sia nelle regole. Solo `admin` può approvare o respingere. Un eventuale profilo legacy `moderator` conserva esclusivamente l’area personale; per rimuovere definitivamente la delega pregressa impostare `role: employee` nella console. Pubblicare sempre le nuove regole nel progetto `tekno-personale`. Per eliminare i dati di test, dalla console Firestore eliminare esclusivamente i documenti delle tre richieste di prova nella raccolta `requests`, senza toccare `profiles` o Authentication.

## Anteprima
Con `dist/config.js` non configurato, la pagina è una demo con nomi e richieste inventati. I due profili demo operano sulla stessa simulazione nella scheda corrente; la chiusura o ricarica della pagina azzera i dati. Non usare dati reali. Lo scambio di ruolo demo avviene solo tramite Esci e la schermata iniziale.

## Attivazione (progetto Firebase **nuovo e isolato**)
1. Creare un nuovo progetto Firebase esclusivamente per TK Personale. **Non usare il progetto Firebase del portale operativo**: l'autenticazione del vecchio portale non è progettata per i nuovi dipendenti.
2. Attivare Authentication con email/password e Firestore, scegliendo regione e impostazioni con l'azienda. Registrare un'app Web nel nuovo progetto.
3. In `dist/config.js` inserire le opzioni Firebase della nuova app e assegnare `expectedPersonnelProjectId` allo stesso ID. Non inserire chiavi Admin SDK o credenziali private. Il codice è già configurato per il progetto `tekno-personale`; quando la configurazione è presente, la demo sparisce e il portale verifica il profilo autenticato; errori di configurazione bloccano l'accesso.
4. Dalla cartella `tk-personale`, distribuire prima le regole del file `firestore.rules` **solo** al nuovo progetto: `firebase deploy --only firestore:rules --project ID_NUOVO_PROGETTO`. Verificare attentamente il progetto in Firebase Console.
5. Creare gli utenti autorizzati nella Console Authentication; per ciascun UID creare il documento `profiles/{uid}` in Firestore con `name` (stringa), `role` (`employee` o `admin`) e `active` (booleano true). Non esiste promozione o creazione di ruoli dal client. Non assegnare ai dipendenti account del gestionale originale. Disabilitare account e profilo quando necessario.
6. Verificare con due account dipendente e un amministratore, anche con accesso diretto alle API: A non deve leggere le richieste di B, elencarle tutte, cambiare ruoli, esiti o richieste; nessun ruolo personale deve poter accedere al vecchio progetto. Utente senza profilo deve essere bloccato; amministratore può decidere solo su richieste pendenti. Eseguire anche test delle date e dei permessi orari. Pubblicare in Hosting dopo la verifica: `firebase deploy --only hosting --project ID_NUOVO_PROGETTO`.
7. Configurare il dominio (ad esempio personale.<dominio aziendale> se disponibile) e autorizzarlo in Firebase Authentication. Fornire ai lavoratori soltanto l'indirizzo dedicato; non modificare l'accesso al vecchio portale.
8. Prima dei dati reali, concordare con il consulente del lavoro conservazione, trattamento, informativa e modalità di formalizzazione. L'esito registra l'UID/nome dell'amministratore e il timestamp server; non è una firma digitale qualificata.

## Controlli
`node --test tests/domain.test.mjs`, `node --check dist/app.js`. Le Security Rules necessitano di test in Firebase Emulator o nel nuovo progetto di prova prima della messa in esercizio. Non è stato effettuato alcun deploy Firebase né creato un account reale.
