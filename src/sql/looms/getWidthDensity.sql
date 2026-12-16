SELECT 
    loom_number,
    sleeve_width, 
    sleeve_density, 
    loom.fabric_recipe_id, 
    machine_loom_id
FROM loom
JOIN machine_loom on loom.machine_loom_id = machine_loom.id
JOIN fabric_recipe on loom.fabric_recipe_id = fabric_recipe.fabric_recipe_id

JOIN sleeve_width_density swd ON fabric_recipe.fabric_wd_id = swd.sleeve_width_density_id
JOIN sleeve_width sw ON swd.sleeve_width_id = sw.sleeve_width_id
JOIN sleeve_density sd ON swd.sleeve_density_id = sd.sleeve_density_id

GROUP BY sleeve_width, sleeve_density, loom_number, loom.fabric_recipe_id, machine_loom_id
