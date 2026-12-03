import caso34 from "./espelho-civil-34.json" with { type: "json" };
import caso35 from "./espelho-civil-35.json" with { type: "json" };
import caso41 from "./espelho-civil-41.json" with { type: "json" };
import caso25 from "./espelho-civil-25.json" with { type: "json" };
import caso28 from "./espelho-civil-28.json" with { type: "json" };
import caso30 from "./espelho-civil-30.json" with { type: "json" };
import caso32 from "./espelho-civil-32.json" with { type: "json" };
import caso36 from "./espelho-civil-36.json" with { type: "json" };
import caso38 from "./espelho-civil-38.json" with { type: "json" };
import caso40 from "./espelho-civil-40.json" with { type: "json" };
import caso42 from "./espelho-civil-42.json" with { type: "json" };
import caso43 from "./espelho-civil-43.json" with { type: "json" };
import caso44 from "./espelho-civil-44.json" with { type: "json" };
import caso45 from "./espelho-civil-45.json" with { type: "json" };
import caso47 from "./espelho-civil-47.json" with { type: "json" };

import atual from "./redacao-atual.json" with { type: "json" };

const espelhos = [caso34, caso35, caso41, caso25, caso28, caso30, caso32, caso36, caso38, caso40, caso42, caso43, caso44, caso45, caso47];

// Cada espelho segue com o que a conferência da lei atual diz sobre ele.
export default espelhos.map(caso => ({ ...caso, atual: { conferidoEm: atual.conferidoEm, ...atual.casos[caso.id] } }));
