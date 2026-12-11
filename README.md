# Tormenta en Alta Mar — StormSinkingBoat3D

Experiencia 3D fotorrealista en **Three.js puro (`r172` vía CDN import map, sin npm ni bundler)** de un bote de madera hundiéndose en medio de una tormenta brutal en alta mar.

## Web en Vivo
**https://thewason3.github.io/StormSinkingBoat3D/**

## Características
- **Océano Tormentoso Gerstner (GLSL):** 6 ondas Gerstner empinadas con normales analíticas + 3 octavas de micro-ondulaciones, espuma rompiente en crestas, dispersión subsuperficial turquesa y reflejos del farol y relámpagos.
- **Bote de Madera Húmeda PBR + Marinero:** Casco clinker con textura procedural de roble mojado, agua inundando y chapoteando dentro del casco, farol ámbar colgante con física de péndulo y marinero con impermeable amarillo.
- **Física de Flotabilidad (4 puntos):** Cabeceo, balanceo y hundimiento progresivo sincronizados exactamente con las olas 3D, con botón para **Achicar Agua (`B`)**.
- **Clima Extremo & Audio Procedural:** Relámpagos 3D ramificados (`L`), lluvia inclinada por el viento, salpicaduras sobre la proa y sonido procedural de tormenta/olas/truenos vía Web Audio API (`M`).
- **Cámaras:** **1ª Persona** inmersiva con vista libre al arrastrar + **Cámara Libre / Dron (`C`)** + **Modo Cine (`H`)** para ocultar toda la interfaz.
