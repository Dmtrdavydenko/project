SELECT 
tl.id,
-- density_id,
-- yarn_id,
yt.yarn_name AS type,
density,
length,
length*density/1000000 AS weight
FROM tape_length tl
JOIN tape_density td ON tl.density_id = td.id
JOIN yarn yt ON tl.yarn_id = yt.id
ORDER BY yarn_id, density_id