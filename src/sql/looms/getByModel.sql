select loom_number, name, ppm, shuttle from loom
JOIN machine_loom ON loom.machine_id = machine_loom.id
ORDER BY loom_number ASC;