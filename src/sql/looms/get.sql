select loom_number, loom.fabric_recipe_id, machine_loom_id from loom
JOIN machine_loom on loom.machine_loom_id = machine_loom.id
ORDER BY loom.loom_number ASC