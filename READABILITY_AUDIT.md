# Čitelnost v0.1_597

Oprava vychází z produkčního MAIN v596 (`0be3be0`). Nemění data ani synchronizaci.

| Oblast | Oprava |
| --- | --- |
| Společné popisky a méně výrazný text | Neprůhledné barvy podle světlého/tmavého režimu, doplněný `--text-muted` |
| Stavové štítky a destruktivní akce | Tmavší zelená/hnědá/červená ve světlém režimu, světlé varianty v tmavém |
| Hlavní tlačítka a dnešní datum | Samostatný tmavší podklad odvozený od zvolené palety, bílý text |
| Finance | Kontrastní částky příjmů/výdajů, podklady štítků, text i placeholdery formulářů a nabídky select |
| Home a navigace | Čitelné popisky, aktivní položky a počítadla upozornění |
| Kalendář | Text sousedního měsíce bez společné opacity celé buňky |
| Odečty, Bazén, Nákupy | Stavové částky a popisy grafů/počtů bez dalšího zeslabení průhledností |
| Předplatné | Tmavší jména dlužníků ve světlém režimu, stav plateb dle tématu |
| Aqua, Nord, Mono | Pevná základní barva pozadí podle světlého/tmavého režimu; odstraněná neplatná kombinace gradientů |
| Texty uvnitř SVG grafů | Popisky os i hodnot používají kontrastní barvu aktuálního tématu |

## Kontrola

`npm run check:contrast` využívá izolovaný Edge/Chrome a syntetickou domácnost stávajícího E2E testu. Vyhodnocuje vykreslené texty a hodnoty/placeholdery polí na složených podkladech, včetně barevných zastavení gradientů a opacity předků. Běžný text má splnit 4,5 : 1, velký text 3 : 1.

Prochází 18 modulů, jejich záložky a rozbalené formuláře v šířkách 390 a 1366 px, světlý a tmavý režim, reprezentativní dialogy a 16 barevných palet na Home, Financích a Kalendáři. Výstupem je lokální `contrast-audit.json`. Neviditelné texty pro čtečky, dekorativní ikony a zakázané ovládací prvky se do výsledku nezapočítávají.

Test povoluje pouze místní statický server; Node i prohlížeč blokují externí síť. Nepracuje s reálnými účty. Výpočet kontrastu je konzervativní aproximace barev gradientu, nenahrazuje měření fyzického displeje ani test zařízení s iOS Safari.

Celý stávající `npm run check` a Chrome E2E zůstávají samostatnými kontrolami. Návrat před opravou: MAIN `0be3be052591da00ceceb59f55b3b5544adedae5` / v596.

## Ověřený výsledek

Lokální Edge: 412 variant, 31606 textových vzorků a 0 nálezů pod stanoveným kontrastem.

Uživatel schválil publikování a nasazení. PR #86: https://github.com/martinspadrna/Domacnost/pull/86. První PR CI potvrdilo celou statickou pipeline i původní Chrome E2E; kontrastní audit zachytil měření během přechodu barev při rychlém přepínání motivů. Audit nyní čeká na dokončení konečných CSS animací/přechodů do 2 sekund a vypisuje konkrétní nálezy do CI logu. Před nasazením musí projít všechny kroky CI.

## Doplnění v0.1_598

v597 je nasazena, PR i MAIN CI prošly (412 variant, 31634 vzorků, 0 nálezů). Přímá vizuální kontrola produkčních Financí navíc odhalila světlý symbol úpravy šablony na světlém tlačítku. Malá tlačítka tiny-ghost-btn nyní používají kontrastní podklad podle tématu; audit zahrnuje i monochromatické ovládací symboly s minimem 3:1. Barevné emoji nejsou měřitelné pomocí CSS barvy textu. Před nasazením v598 musí znovu projít úplné CI.

## Mobilní kontrola v0.1_599

v598 byla následně nasazena přes PR #87 na MAIN `65f0d2b87c4014fa8b3d2be028b80172f339e89e`, Vercel `dpl_GmE756v85LFAm5wBfdcefEWfYTAk` READY. PR i MAIN CI prošly; audit 32804 vzorků ve 412 variantách bez nálezů.

V cloudovém prohlížeči byl zkontrolován produkční vzhled při šířkách 360 a 390 px: přehledy, navigace, formuláře a záložky modulů. V 51 zaznamenaných variantách nebylo zjištěno přetékání celé stránky, neúmyslné oříznutí ovládacích prvků ani viditelné formulářové pole s písmem pod 16 px. Vodorovné posouvání kalendáře, hodinové předpovědi a záložek je omezené na jejich vlastní kontejnery.

Nalezená drobnost: skutečná tlačítka pro odebrání sdílení/služby v Předplatném měla jen 20/22 px. v599 jim v mobilním rozložení do 899 px nebo při primárním dotykovém ovládání dává plochu 44 × 44 px a dovoluje obalovým štítkům zalamovat obsah. To pokrývá také telefon naležato. Nativní checkboxy se posuzují spolu s klikacím popiskem; nejde o stejný případ jako samostatný 20px křížek. Bez zásahu do dat nebo chování akcí. Fyzický iOS Safari a softwarová klávesnice nebyly touto kontrolou emulovány.
