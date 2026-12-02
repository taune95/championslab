# Workshop-app for BDO Advokater: steg for steg

Denne guiden tar deg fra en zip-fil til en ferdig app på nett. Du trenger ingen programmeringserfaring. Regn med 45 til 60 minutter første gang.

## Hva du får

Deltakerne skanner en QR-kode på storskjermen, velger gruppe og kommer rett til et dashboard med kategoriene dere skal gjennom. De skriver inn gruppens svar på mobilen. Du som vert har et eget panel der svarene dukker opp fortløpende (oppdateres hvert tredje sekund). Der åpner og stenger du kategorier etter hvert som dere går gjennom agendaen, og laster ned alle svar som Excel eller som tekst du kan lime rett inn i Claude.

Appen har tre sider:

| Side | Adresse | Hvem |
|---|---|---|
| Innlogging | `din-app.vercel.app` | Alle |
| Deltakerdashboard | `din-app.vercel.app/workshop` | Deltakere med koden BDOADV |
| Vertspanel | `din-app.vercel.app/vert` | Deg, med din egen vertskode |
| QR-skjerm | `din-app.vercel.app/vert/skjerm` | Vises på storskjermen |

Både deltakere og vert logger inn i samme felt. Koden avgjør hvor du havner.

## Slik henger de tre tjenestene sammen

Tenk på det som et hus. **GitHub** er tegningene (koden lagres der). **Vercel** bygger huset og holder det åpent på internett. **Supabase** er arkivskapet der alle kategorier, spørsmål og svar ligger. Endrer du tegningene i GitHub, bygger Vercel huset på nytt automatisk.

---

## Steg 0: Pakk ut zip-filen

1. Last ned `bdo-advokater-workshop.zip` og dobbeltklikk på den.
2. Du får en mappe som heter `bdo-advokater-workshop`. Åpne den og se at du har mapper som `app`, `lib`, `public` og `supabase`, og filer som `package.json` og `README.md`.

---

## Steg 1: Lag databasen i Supabase

### 1.1 Opprett prosjekt

1. Gå til [supabase.com](https://supabase.com) og logg inn.
2. Trykk **New project**.
3. Fyll ut:
   - **Name:** `bdo-adv-workshop`
   - **Database Password:** trykk **Generate a password** og lagre passordet et trygt sted.
   - **Region:** velg **North EU (Stockholm)** eller **Central EU (Frankfurt)**. Da blir svarene lagret i EU.
4. Trykk **Create new project** og vent til prosjektet er klart (et par minutter).

### 1.2 Lag tabellene

1. I menyen til venstre, trykk **SQL Editor**.
2. Trykk **New query** (eller plusstegnet).
3. Åpne filen `supabase/1-oppsett.sql` fra zip-mappen i Notisblokk (Windows) eller TextEdit (Mac). Merk alt (Ctrl+A / Cmd+A), kopier, og lim inn i Supabase.
4. Trykk **Run** nederst til høyre. Du skal se meldingen *Success. No rows returned*.

### 1.3 Legg inn kategorier og spørsmål

1. Åpne `supabase/2-sporsmal.sql`. Filen inneholder fire eksempelkategorier med to spørsmål hver.
2. Bytt ut tekstene med deres egne. Alt mellom enkle anførselstegn (`'slik'`) er tekst du kan endre. Mønsteret er:
   - `'Tittel'` er kategorinavnet
   - `'Beskrivelse'` vises under tittelen
   - tallet etterpå (`1`, `2`, `3`) er rekkefølgen
   - `true` betyr at kategorien er åpen fra start, `false` betyr stengt til du åpner den
   - Hvert spørsmål står på egen linje: `('Spørsmålstekst', 'Hjelpetekst', 1),`. Skriv `null` i stedet for hjelpetekst hvis du ikke vil ha noen.
3. To fallgruver: bruker du apostrof inni en tekst, skriv den dobbelt (`'Vi''re'`). Siste spørsmål i hver blokk har **ikke** komma etter seg.
4. Lim inn i en ny query i SQL Editor og trykk **Run**.
5. Kontroller: trykk **Table Editor** i menyen til venstre og se på tabellene `categories` og `questions`.

Du kan også endre tekster direkte i **Table Editor** senere. Dobbeltklikk på en celle, skriv, trykk Enter.

### 1.3b Slå på prioritering

Åpne `supabase/3-prioritering.sql`, lim innholdet inn i en ny query i SQL Editor og trykk **Run**. Filen kan kjøres flere ganger uten å gjøre skade.

### 1.4 Hent de to nøklene

Appen trenger adressen til databasen og en hemmelig nøkkel.

1. Trykk på tannhjulet **Project Settings** nederst i menyen til venstre.
2. **Prosjektadressen:** gå til **Data API** (eller **API**) og kopier **Project URL**. Den ser slik ut: `https://abcdefghijkl.supabase.co`
3. **Den hemmelige nøkkelen:** gå til **API Keys**.
   - Ser du fanen **Publishable and secret keys**: kopier **Secret key** (starter med `sb_secret_`). Lag en ny hvis det ikke finnes noen.
   - Ser du bare **Legacy API keys**: kopier **service_role** (trykk Reveal først).
4. Lim begge inn i et midlertidig notat. Du trenger dem i steg 3.

> Den hemmelige nøkkelen gir full tilgang til databasen. Del den aldri på e-post eller Teams, og lim den aldri inn i koden. Den skal bare ligge i Vercel.

---

## Steg 2: Last opp koden til GitHub

1. Gå til [github.com](https://github.com) og logg inn.
2. Trykk **+** øverst til høyre, så **New repository**.
3. Fyll ut:
   - **Repository name:** `bdo-advokater-workshop`
   - Velg **Private**.
   - La resten stå som det er.
4. Trykk **Create repository**.
5. På siden du kommer til, trykk lenken **uploading an existing file**.
6. Åpne mappen `bdo-advokater-workshop` på maskinen din. Merk **alt innholdet** i mappen (mappene `app`, `components`, `lib`, `public`, `supabase` og alle filene) og dra det inn i nettleservinduet. Dra innholdet, selve mappen skal bli igjen.
7. Vent til alle filene er listet opp. Trykk **Commit changes** nederst.
8. Kontroller at du ser `package.json` og mappen `app` på forsiden av repoet. Ligger alt inni en ekstra mappe, har du dratt inn selve mappen. Slett repoet (Settings > nederst) og prøv igjen.

Filen `.gitignore` kan være skjult på Mac og bli med eller ikke. Appen fungerer uansett.

---

## Steg 3: Publiser appen med Vercel

### 3.1 Koble til GitHub

1. Gå til [vercel.com](https://vercel.com) og logg inn med GitHub-kontoen din.
2. Trykk **Add New...** og velg **Project**.
3. Finn `bdo-advokater-workshop` i listen og trykk **Import**. Ser du ikke repoet, trykk **Adjust GitHub App Permissions** og gi Vercel tilgang til det.
4. Vercel kjenner igjen at dette er Next.js. La **Framework Preset** stå på **Next.js**.

### 3.2 Legg inn de fem innstillingene

Før du trykker Deploy: åpne **Environment Variables** og legg inn disse fem, én om gangen. Navnet skrives nøyaktig slik det står, med store bokstaver og understrek.

| Name (venstre felt) | Value (høyre felt) |
|---|---|
| `SUPABASE_URL` | Project URL fra steg 1.4 |
| `SUPABASE_SERVICE_ROLE_KEY` | Den hemmelige nøkkelen fra steg 1.4 |
| `PARTICIPANT_CODE` | `BDOADV` |
| `HOST_CODE` | Din egen vertskode. Velg noe langt og unikt, for eksempel `Fjordvert-2026-Kaffekopp` |
| `SESSION_SECRET` | En lang tilfeldig tekst på minst 32 tegn. Lag en med en passordgenerator. |

Tips: filen `miljovariabler-eksempel.txt` i zip-mappen har samme liste.

### 3.3 Publiser

1. Trykk **Deploy**.
2. Vent et par minutter. Når du ser konfetti og et skjermbilde av appen, er den ute.
3. Trykk **Continue to Dashboard**. Under **Domains** finner du adressen, for eksempel `bdo-advokater-workshop.vercel.app`.

Vil du ha en kortere adresse? Gå til **Settings > Domains** i Vercel-prosjektet og endre navnet foran `.vercel.app`, for eksempel `bdoadv-ledersamling.vercel.app`.

---

## Steg 4: Test før workshopen

Gjør dette dagen før, med mobilen og PC-en.

1. **Vert:** Gå til adressen på PC-en. Skriv vertskoden din. Du havner i vertspanelet.
2. **QR:** Trykk **Vis QR-kode**. Et nytt vindu åpnes med QR-koden.
3. **Deltaker:** Skann QR-koden med mobilkameraet. Du skal komme rett til gruppevalget. Velg en gruppe og skriv navnet ditt.
4. Åpne en kategori på mobilen og send inn et svar.
5. Se på PC-en. Svaret dukker opp i vertspanelet innen tre sekunder, med en rød markering i kanten.
6. Steng en kategori i vertspanelet (fjern haken ved **Åpen**). Innen åtte sekunder ser du at den blir grå på mobilen.
7. Trykk **Excel (CSV)** og **Tekst til Claude (Markdown)** og se at filene lastes ned.
8. Når alt fungerer: trykk **Slett alle svar (etter testing)** nederst i vertspanelet, skriv `SLETT` og trykk OK. Nå er appen klar.

Test gjerne med én kollega i en annen gruppe samtidig, så ser du at gruppene holdes adskilt.

---

## Steg 5: Slik bruker du appen på selve dagen

**Før start**
- Logg inn som vert på PC-en som er koblet til storskjermen.
- Sett de kategoriene dere skal starte med til **Åpen**, resten til **Stengt**.
- Åpne QR-skjermen og vis den mens folk kommer inn.

**Underveis**
- Åpne neste kategori når dere kommer dit. Deltakerne ser den på mobilen uten å laste siden på nytt.
- Vil du vise svarene på storskjermen, huk av for **Stor tekst for storskjerm**.
- Nye svar får en rød kant i noen sekunder, så du ser hva som nettopp kom inn.
- Under hvert spørsmål står det hvilke grupper som ikke har svart ennå.
- Upassende svar sletter du med **Slett**.

**Prioritering av tiltak**
- Når gruppene har svart på et spørsmål, trykker du **Start prioritering** på spørsmålet i vertspanelet. Knappen blir rød når alle grupper har svart. Slett gjerne duplikater først.
- Alle deltakere får et banner på mobilen («Prioritering er åpen») og velger sine tre viktigste tiltak. De kan endre valgene til du avslutter.
- Trykk **Storskjerm** øverst i vertspanelet og vis vinduet på skjermen. Det følger automatisk spørsmålet som prioriteres. Stemmetallene vises først når du trykker **Avslutt og vis resultat**.
- Deltakerne ser også resultatet på mobilen. Antall valg per person endrer du i `lib/config.js` (`votesPerPerson`).
- Hver mobil teller som én stemmegiver. Deler en gruppe én mobil, får gruppen bare tre valg totalt.

**Etterpå**
- **PowerPoint (BDO-mal):** lager en presentasjon i BDOs offisielle norske mal. Du får forside, én kapittelslide per kategori, én slide per spørsmål med gruppenes svar i to kolonner, og avslutningsslide med BDOs disclaimer. Mange svar fordeles automatisk over flere slides. Spørsmål uten svar hoppes over. Filen lages i nettleseren din og tar noen sekunder.
- **Excel (CSV):** åpnes direkte i Excel med kolonnene Kategori, Spørsmål, Gruppe, Navn, Svar og Tidspunkt. Filtrer og sorter som du vil.
- **Tekst til Claude (Markdown):** alle svar ryddig sortert etter kategori, spørsmål og gruppe. Last opp filen i Claude og be om for eksempel en oppsummering, tema på tvers av gruppene eller et utkast til referat.

Viser Excel alt i én kolonne? Det skjer når Excel er satt opp med engelsk språk. Bruk da **Data > Fra tekst/CSV** og velg semikolon som skilletegn.

---

## Endringer senere

**Endre spørsmål eller kategorier:** Supabase > Table Editor. Endringene vises i appen med en gang. Ingen ny publisering trengs.

**Endre gruppene eller tittelen:** Gå til repoet i GitHub, åpne `lib/config.js`, trykk på blyanten (Edit), endre teksten og trykk **Commit changes**. Vercel publiserer automatisk på nytt i løpet av et par minutter.

**Bytte vertskode eller deltakerkode:** Vercel > prosjektet > **Settings > Environment Variables**. Endre verdien og lagre. Gå så til **Deployments**, trykk de tre prikkene på den øverste og velg **Redeploy**. Nye innstillinger virker først etter en ny publisering.

---

## Når noe går galt

| Det du ser | Hva du gjør |
|---|---|
| Deploy feiler i Vercel | Trykk på den mislykkede publiseringen og les loggen. Står det at `package.json` mangler, ligger filene i feil mappe i GitHub (se steg 2.8). |
| «Koden stemmer ikke» med riktig kode | Sjekk stavingen av `HOST_CODE` og `PARTICIPANT_CODE` i Vercel. Har du endret dem, husk Redeploy. |
| Vertspanelet sier «Mistet kontakt» | Sjekk at `SUPABASE_URL` og `SUPABASE_SERVICE_ROLE_KEY` er riktige. Sjekk også at Supabase-prosjektet ikke er satt på pause (se under). |
| Feilmelding om `relation "categories" does not exist` | Du har hoppet over steg 1.2. Kjør `1-oppsett.sql`. |
| Ingen kategorier vises | Du har hoppet over steg 1.3, eller SQL-en feilet. Se Table Editor. |
| Deltaker ser ikke en kategori | Den står som **Stengt** i vertspanelet. |

**Viktig om gratisversjonen av Supabase:** prosjekter uten aktivitet på sju dager settes på pause. Logg inn på Supabase og åpne prosjektet dagen før workshopen. Står det **Paused**, trykk **Restore**.

---

## Sikkerhet og personvern

- Koden for deltakere er felles, så alle som får den kan logge inn. Del den bare i rommet.
- Vertskoden gir tilgang til alle svar. Hold den for deg selv.
- Databasen er låst for alle andre enn appen. Den hemmelige nøkkelen ligger bare i Vercel og sendes aldri til mobilene.
- Be deltakerne om å unngå klientnavn og personopplysninger i svarene. Det er en god regel uansett.
- Når workshopen er ferdig og du har lastet ned svarene, kan du slette alt: Supabase > Project Settings > General > **Delete project**. Vercel-prosjektet slettes under Settings > Advanced.

---

## For den nysgjerrige: hva ligger hvor

| Fil eller mappe | Hva den gjør |
|---|---|
| `app/page.js` | Innloggingssiden |
| `app/workshop/page.js` | Deltakerens dashboard og spørsmål |
| `app/vert/page.js` | Vertspanelet |
| `app/vert/skjerm/page.js` | QR-skjermen |
| `app/vert/prioritering/page.js` | Storskjermen for prioritering |
| `app/api/...` | Serverdelen som snakker med Supabase og sjekker kodene |
| `app/globals.css` | Utseendet: BDO-farger, typografi og oppsett |
| `lib/config.js` | Tittel, undertittel og grupper |
| `lib/pptx-export.js` | Lager PowerPoint fra svarene |
| `public/` | Offisiell BDO-logo, cornerstone og PowerPoint-malen `bdo-mal.pptx` |
| `supabase/` | SQL-filene fra steg 1 |

Vertspanelet henter nye svar hvert tredje sekund via serverdelen. Slik kan databasen være helt lukket for alle andre enn appen, og du slipper å sette opp Supabase Realtime. For en workshop med noen titalls deltakere oppleves det som sanntid.
