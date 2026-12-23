# TK Personale – procedura documentale v1

La piattaforma resta pubblicata su GitHub Pages; Firebase Authentication e Cloud Firestore sono quelli del progetto dedicato `tekno-personale`. Non occorrono Firebase Storage o Hosting. Non pubblicare credenziali, richieste o firme in GitHub.

## Attivazione controllata
1. Attendere il deploy GitHub Pages e verificare la versione 20261223-1.
2. In Firebase Console, progetto **tekno-personale**, Firestore → Regole, sostituire le regole del progetto con il contenuto di `tk-personale/firestore.rules`, pubblicare e verificare che la console non segnali errori.
3. In Firestore → Dati, creare la raccolta `settings`, documento `documentWorkflow`, campo `enabled` di tipo **boolean**, valore **true**. Senza questo documento la procedura precedente resta attiva.
4. Aggiornare le pagine e fare una prova con un dipendente e Emanuele Angeli: nuova richiesta, firma a mano, password, storico PDF; approvazione con seconda firma e password; verifica di entrambe le firme nel PDF concluso. Verificare anche la decisione negativa, smartphone e isolamento tra dipendenti. I vecchi client non possono salvare richieste unsigned dopo l'attivazione.
5. Se occorre sospendere la nuova procedura, modificare soltanto `enabled` a false; non ripristinare regole vecchie. Le richieste già sottoscritte richiedono comunque una decisione sottoscritta.

## Dati e limiti
- Identità e timestamp server, immagini PNG limitate per richiesta, esito e motivazione sono archiviati in Firestore. Le regole limitano lettura e scrittura ai ruoli autorizzati; i client non possono cancellare richieste, modificare i dati iniziali o riscrivere esiti conclusi.
- I PDF A4 sono generati sul dispositivo dai dati registrati; non sono file binari immutabili conservati a norma, non sono firmati crittograficamente e non sono PDF/A. L'impronta SHA-256 è riferita ai dati, non a una firma digitale. Il codice documento è un identificativo unico non progressivo.
- Le richieste antecedenti non acquisiscono firme retroattivamente; il documento le distingue. Se una vecchia richiesta in attesa viene decisa dopo l'attivazione, può riportare la sola firma del valutatore.
- Le firme sono sottoscrizioni elettroniche semplici. La conferma password e autenticazione recente migliorano la tracciabilità; non sono servizi di firma avanzata, qualificata o marcatura temporale qualificata. Validare il processo con il consulente del lavoro e le misure privacy/conservazione prima di sostituire in via definitiva il cartaceo.
- Ogni utente dovrebbe cambiare la password iniziale e mantenerla personale. Non inserire dati sanitari o altri dati non necessari nelle note. Nessun recupero via email per gli indirizzi tecnici: gestione riservata dell'amministrazione.
