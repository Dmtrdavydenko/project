/*SELECT
    t.yarn,
    t.density,
    t.color_name,
    t.additive_name,

    COUNT(*) AS positions_count,

    /* =========================================
       ОБЩИЙ РАСХОД ЛЕНТЫ
    ========================================= */

    ROUND(
        SUM(t.consumption_per_shift),
        2
    ) AS total_consumption_shift,

    ROUND(
        SUM(t.consumption_per_min),
        2
    ) AS total_consumption_min,

    /* =========================================
       МЕТРЫ ТКАНИ
    ========================================= */

    ROUND(
        SUM(t.fabric_meter_shift),
        2
    ) AS total_fabric_meter_shift,

    ROUND(
        SUM(t.fabric_meter_min),
        2
    ) AS total_fabric_meter_min,

    /* =========================================
       total_threads_10cm
       сколько уточных нитей приходится
       на 10 см ткани

       total_weft_cm
       сколько сантиметров ткани
       покрывает группа лент

       пример:
       2 утка по 19

       38 нитей / 10 см
       каждая лента:
       19 нитей / 5 см

       поэтому:
       10 / weft_count
    ========================================= */

    ROUND(
        SUM(t.total_threads_10cm),
        2
    ) AS total_threads_10cm,

    ROUND(
        SUM(t.total_weft_cm),
        2
    ) AS total_weft_cm,

    /* =========================================
       ОСНОВА
    ========================================= */

    ROUND(
        SUM(t.total_threads_width),
        2
    ) AS total_threads_width

FROM (

    /* =====================================================
       ОСНОВА
    ===================================================== */

    SELECT
        l.loom_number,

        'warp' AS yarn,

        td.density,
        c.color_name,
        a.additive_name,

        speed.speed_m_min AS fabric_meter_min,

        speed.speed_m_min * 720 AS fabric_meter_shift,

        /* =====================================
           ОСНОВА
        ===================================== */

        wq_warp.warp_quantity AS total_threads_width,

        0 AS total_threads_10cm,

        0 AS total_weft_cm,

        /* =====================================
           РАСХОД ОСНОВЫ

           скорость ткани × кол-во нитей
        ===================================== */

        ROUND(
            speed.speed_m_min
            * wq_warp.warp_quantity,
            4
        ) AS consumption_per_min,

        ROUND(
            speed.speed_m_min
            * wq_warp.warp_quantity
            * 720,
            4
        ) AS consumption_per_shift

    FROM loom l

    JOIN (

        /* =====================================
           СКОРОСТЬ ТКАНИ

           ppm = прокидки в минуту

           если:
           1 уток 39/10см

           скорость:
           1200 / (39*10)

           если:
           2 утка по 19

           фактически:
           38 нитей / 10 см

           но каждый челнок работает
           только половину ppm

           поэтому:

           (ppm / weft_count) / (weft_quantity * 10)

        ===================================== */

        SELECT
            l2.loom_number,

            lm2.ppm,

            COUNT(*) AS weft_count,

            MAX(wq2.weft_quantity) AS weft_quantity,

            ROUND(
                (
                    lm2.ppm / COUNT(*)
                )
                /
                (
                    MAX(wq2.weft_quantity) * 10
                ),
                4
            ) AS speed_m_min

        FROM loom l2

        JOIN machine_loom lm2
            ON l2.machine_loom_id = lm2.id

        JOIN fabric_recipe fr2
            ON l2.fabric_type_id = fr2.fabric_type_id

        JOIN yarn yt2
            ON fr2.yarn_id = yt2.id

        LEFT JOIN weft_quantity wq2
            ON fr2.quantity_id = wq2.weft_id

        WHERE yt2.yarn_name = 'weft'

        GROUP BY
            l2.loom_number,
            lm2.ppm

    ) speed

        ON l.loom_number = speed.loom_number

    JOIN fabric_recipe fr
        ON l.fabric_type_id = fr.fabric_type_id

    JOIN yarn yt
        ON fr.yarn_id = yt.id
       AND yt.yarn_name = 'warp'

    LEFT JOIN warp_quantity wq_warp
        ON fr.quantity_id = wq_warp.warp_id

    JOIN tape_speed ts
        ON fr.tape_recipe_id = ts.recipe_id

    JOIN tape_density td
        ON ts.density_id = td.id

    JOIN color c
        ON fr.color_id = c.id

    JOIN additive a
        ON fr.additive_id = a.id

    UNION ALL

    /* =====================================================
       УТОК
    ===================================================== */

    SELECT
        l.loom_number,

        'weft' AS yarn,

        td.density,
        c.color_name,
        a.additive_name,

        speed.speed_m_min AS fabric_meter_min,

        speed.speed_m_min * 720 AS fabric_meter_shift,


        0 AS total_threads_width,


        wq.weft_quantity AS total_threads_10cm,



        (
            10 / speed.weft_count
        ) AS total_weft_cm,



        ROUND(
            (
                speed.speed_m_min
                *
                (
                    sw.sleeve_width * 2 / 100
                )
                *
                (
                    wq.weft_quantity * 10
                )
            ),
            4
        ) AS consumption_per_min,

        ROUND(
            (
                speed.speed_m_min
                *
                (
                    sw.sleeve_width * 2 / 100
                )
                *
                (
                    wq.weft_quantity * 10
                )
            ) * 720,
            4
        ) AS consumption_per_shift

    FROM loom l

    JOIN (

        SELECT
            l2.loom_number,

            lm2.ppm,

            COUNT(*) AS weft_count,

            MAX(wq2.weft_quantity) AS weft_quantity,

            ROUND(
                (
                    lm2.ppm / COUNT(*)
                )
                /
                (
                    MAX(wq2.weft_quantity) * 10
                ),
                4
            ) AS speed_m_min

        FROM loom l2

        JOIN machine_loom lm2
            ON l2.machine_loom_id = lm2.id

        JOIN fabric_recipe fr2
            ON l2.fabric_type_id = fr2.fabric_type_id

        JOIN yarn yt2
            ON fr2.yarn_id = yt2.id

        LEFT JOIN weft_quantity wq2
            ON fr2.quantity_id = wq2.weft_id

        WHERE yt2.yarn_name = 'weft'

        GROUP BY
            l2.loom_number,
            lm2.ppm

    ) speed

        ON l.loom_number = speed.loom_number

    JOIN fabric_recipe fr
        ON l.fabric_type_id = fr.fabric_type_id

    JOIN yarn yt
        ON fr.yarn_id = yt.id
       AND yt.yarn_name = 'weft'

    LEFT JOIN weft_quantity wq
        ON fr.quantity_id = wq.weft_id

    JOIN sleeve_width_density swd
        ON fr.fabric_wd_id = swd.sleeve_width_density_id

    JOIN sleeve_width sw
        ON swd.sleeve_width_id = sw.sleeve_width_id

    JOIN tape_speed ts
        ON fr.tape_recipe_id = ts.recipe_id

    JOIN tape_density td
        ON ts.density_id = td.id

    JOIN color c
        ON fr.color_id = c.id

    JOIN additive a
        ON fr.additive_id = a.id

) t

GROUP BY
    t.yarn,
    t.density,
    t.color_name,
    t.additive_name


ORDER BY
    t.yarn,
    total_consumption_shift;
    */
    SELECT
    t.yarn,
    t.density,
    t.color_name,
    t.additive_name,

    COUNT(*) AS positions_count,

    ROUND(SUM(t.consumption_per_shift), 2)
        AS total_consumption_shift,

    ROUND(SUM(t.consumption_per_min), 2)
        AS total_consumption_min,

    ROUND(SUM(t.fabric_meter_shift), 2)
        AS total_fabric_meter_shift,

    ROUND(SUM(t.fabric_meter_min), 2)
        AS total_fabric_meter_min,

    ROUND(SUM(t.total_threads_10cm), 2)
        AS total_threads_10cm,

    ROUND(SUM(t.total_weft_cm), 2)
        AS total_weft_cm,

    ROUND(SUM(t.total_threads_width), 2)
        AS total_threads_width

FROM (

    /* =====================================================
       ОСНОВА
    ===================================================== */

    SELECT
        l.loom_number,
        'warp' AS yarn,

        td.density,
        c.color_name,
        a.additive_name,

        speed.speed_m_min AS fabric_meter_min,
        speed.speed_m_min * 720 AS fabric_meter_shift,

        wq_warp.warp_quantity AS total_threads_width,

        0 AS total_threads_10cm,
        0 AS total_weft_cm,

        ROUND(
            speed.speed_m_min * wq_warp.warp_quantity,
            4
        ) AS consumption_per_min,

        ROUND(
            speed.speed_m_min
            * wq_warp.warp_quantity
            * 720,
            4
        ) AS consumption_per_shift

    FROM production_plan pp

    JOIN production_plan_loom ppl
        ON ppl.production_plan_id = pp.id

    JOIN loom l
        ON l.id = ppl.loom_id

    JOIN sleeve_width_density swd
        ON swd.sleeve_width_density_id = ppl.fabric_type_id

    JOIN sleeve_width sw
        ON sw.sleeve_width_id = swd.sleeve_width_id

    JOIN (

        SELECT
            l2.id AS loom_id,
            lm2.ppm,

            COUNT(*) AS weft_count,

            MAX(wq2.weft_quantity) AS weft_quantity,

            ROUND(
                (
                    lm2.ppm / COUNT(*)
                )
                /
                (
                    MAX(wq2.weft_quantity) * 10
                ),
                4
            ) AS speed_m_min

        FROM production_plan pp2

        JOIN production_plan_loom ppl2
            ON ppl2.production_plan_id = pp2.id

        JOIN loom l2
            ON l2.id = ppl2.loom_id

        JOIN machine_loom lm2
            ON l2.machine_loom_id = lm2.id

        JOIN fabric_recipe_item fri2
            ON fri2.fabric_type_id = pp2.fabric_type_id
           AND fri2.fabric = ppl2.fabric_type_id

        JOIN yarn yt2
            ON fri2.yarn_id = yt2.id
           AND yt2.yarn_name = 'weft'

        LEFT JOIN weft_quantity wq2
            ON fri2.quantity_id = wq2.weft_id

        GROUP BY
            l2.id,
            lm2.ppm

    ) speed
        ON speed.loom_id = l.id

    JOIN fabric_recipe_item fri
        ON fri.fabric_type_id = pp.fabric_type_id
       AND fri.fabric = ppl.fabric_type_id

    JOIN yarn yt
        ON fri.yarn_id = yt.id
       AND yt.yarn_name = 'warp'

    LEFT JOIN warp_quantity wq_warp
        ON fri.quantity_id = wq_warp.warp_id

    JOIN tape_recipe tr
        ON fri.recipe_tape = tr.id

    JOIN tape t1
        ON tr.tape_id = t1.id

    JOIN tape_density td
        ON t1.density_id = td.id

    JOIN color c
        ON tr.color_id = c.id

    JOIN additive a
        ON tr.additive_id = a.id

    UNION ALL

    /* =====================================================
       УТОК
    ===================================================== */

    SELECT
        l.loom_number,
        'weft' AS yarn,

        td.density,
        c.color_name,
        a.additive_name,

        speed.speed_m_min AS fabric_meter_min,
        speed.speed_m_min * 720 AS fabric_meter_shift,

        0 AS total_threads_width,

        wq.weft_quantity AS total_threads_10cm,

        (
            10 / speed.weft_count
        ) AS total_weft_cm,

        ROUND(
            (
                speed.speed_m_min
                * (sw.sleeve_width * 2 / 100)
                * (wq.weft_quantity * 10)
            ),
            4
        ) AS consumption_per_min,

        ROUND(
            (
                speed.speed_m_min
                * (sw.sleeve_width * 2 / 100)
                * (wq.weft_quantity * 10)
            ) * 720,
            4
        ) AS consumption_per_shift

    FROM production_plan pp

    JOIN production_plan_loom ppl
        ON ppl.production_plan_id = pp.id

    JOIN loom l
        ON l.id = ppl.loom_id

    JOIN sleeve_width_density swd
        ON swd.sleeve_width_density_id = ppl.fabric_type_id

    JOIN sleeve_width sw
        ON sw.sleeve_width_id = swd.sleeve_width_id

    JOIN (

        SELECT
            l2.id AS loom_id,
            lm2.ppm,

            COUNT(*) AS weft_count,

            MAX(wq2.weft_quantity) AS weft_quantity,

            ROUND(
                (
                    lm2.ppm / COUNT(*)
                )
                /
                (
                    MAX(wq2.weft_quantity) * 10
                ),
                4
            ) AS speed_m_min

        FROM production_plan pp2

        JOIN production_plan_loom ppl2
            ON ppl2.production_plan_id = pp2.id

        JOIN loom l2
            ON l2.id = ppl2.loom_id

        JOIN machine_loom lm2
            ON l2.machine_loom_id = lm2.id

        JOIN fabric_recipe_item fri2
            ON fri2.fabric_type_id = pp2.fabric_type_id
           AND fri2.fabric = ppl2.fabric_type_id

        JOIN yarn yt2
            ON fri2.yarn_id = yt2.id
           AND yt2.yarn_name = 'weft'

        LEFT JOIN weft_quantity wq2
            ON fri2.quantity_id = wq2.weft_id

        GROUP BY
            l2.id,
            lm2.ppm

    ) speed
        ON speed.loom_id = l.id

    JOIN fabric_recipe_item fri
        ON fri.fabric_type_id = pp.fabric_type_id
       AND fri.fabric = ppl.fabric_type_id

    JOIN yarn yt
        ON fri.yarn_id = yt.id
       AND yt.yarn_name = 'weft'

    LEFT JOIN weft_quantity wq
        ON fri.quantity_id = wq.weft_id

    JOIN tape_recipe tr
        ON fri.recipe_tape = tr.id

    JOIN tape t1
        ON tr.tape_id = t1.id

    JOIN tape_density td
        ON t1.density_id = td.id

    JOIN color c
        ON tr.color_id = c.id

    JOIN additive a
        ON tr.additive_id = a.id

) t

GROUP BY
    t.yarn,
    t.density,
    t.color_name,
    t.additive_name

ORDER BY
    t.yarn,
    total_consumption_shift;