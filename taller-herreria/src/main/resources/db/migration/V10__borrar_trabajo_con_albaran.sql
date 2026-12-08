-- Un trabajo que ya está en un albarán SE PUEDE BORRAR (decidido con el taller,
-- diciembre de 2026). Antes se cortaba con un 409 ("borre antes el albarán").
--
-- El albarán no pierde nada: al crearse copió los datos, materiales, fotos y
-- firma del trabajo. Lo único que lo une a su trabajo es esta tabla de
-- relación, y la fila se CONSERVA aunque el trabajo desaparezca: así la ficha
-- del albarán sigue diciendo de qué trabajo salió ("nº 12, ya borrado").
--
-- Para eso sobra la clave foránea hacia trabajos, que impedía justo eso.
-- Se queda todo lo demás:
--   - la clave foránea hacia albaranes, con su cascada: al borrar el albarán
--     se van sus filas aquí;
--   - uq_albaran_trabajo_unico: un trabajo, como mucho, en un albarán. Un id
--     borrado no puede volver a usarse (los ids salen de una secuencia que no
--     retrocede), así que no estorba.

ALTER TABLE albaran_trabajos DROP CONSTRAINT fk_albtrab_trabajo;
