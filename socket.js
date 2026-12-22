const mimeTypes = {
  ".txt": "text/plain",
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".ico": "image/x-icon",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".json": "application/json",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};
const fs = require("fs"); // For interacting with the file system
const http = require("http");
const path = require("path"); // For working with file and directory paths
const WebSocket = require("ws"); // Исправлено: используйте правильное имя переменной
const wss = new WebSocket.Server({ noServer: true });

const clients = new Set();

const server = http.createServer((req, res) => {
  // res.writeHead(200, { 'Content-Type': 'text/plain' });
  // res.end('WebSocket server is running\n');
  const parsedUrl = new URL(req.url, "https://worktime.glitch.me/");
  let pathName = parsedUrl.pathname;
  let ext = path.extname(pathName);

  if (pathName === "/") {
    ext = ".html";
    pathName = "/index.html";
  } else if (!ext) {
    ext = ".html";
    pathName += ext;
  }

  let filePath = path.join(process.cwd(), "/public", pathName);

  fs.exists(filePath, function (exists, err) {
    if (!exists || !mimeTypes[ext]) {
      console.log("File does not exist: " + pathName);
      res.writeHead(404, { "Content-Type": "text/plain" });
      res.write("404 Not Found");
      res.end();
      return;
    }
    res.writeHead(200, { "Content-Type": mimeTypes[ext] });
    console.log(filePath);
    const fileStream = fs.createReadStream(filePath);
    fileStream.pipe(res);
  });
});

server.on("upgrade", (req, socket, head) => {
  wss.handleUpgrade(req, socket, head, onSocketConnect);
});

function onSocketConnect(ws) {
  clients.add(ws);
  ws.on("message", function (message) {
    console.log(message.toString('utf-8'));
    // Ограничение на 50 символов
    // message = message.slice(0, 50);
    for (let client of clients) {
      client.send(message);
    }
  });
  ws.on("close", function () {
    clients.delete(ws);
  });
}


server.listen(process.env.PORT, () => {
  console.log("Server is listening on port 3000");
});



server.on("request", async (req, res) => {
    const parsedUrl = new URL(req.url, `http://${req.headers.host}`);
    const pathname = parsedUrl.pathname;

    const endpoint = `${req.method} ${parsedUrl.pathname}`;
    const requestPath = {
        method: req.method,
        path: parsedUrl.pathname
    };
    // Главная страница — ссылка для авторизации Haha.ru
    if (pathname === "/conecthh") {

        const parsedUrl = new URL(req.url, `http://${req.headers.host}`);
        oauthState = crypto.randomBytes(32).toString("hex");
        const pathname = parsedUrl.pathname;
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        const authUrl = "https://hh.ru/oauth/authorize?" +
            new URLSearchParams({
                response_type: "code",
                client_id: process.env.HH_CLIENT_ID,
                redirect_uri: process.env.HH_REDIRECT_URI,
                state: oauthState
            });
        res.end(`
                <html>
                  <head><title>HH.ru OAuth</title></head>
                  <body>
                    <h1>HH.ru OAuth</h1>
                    <p><a href="${authUrl}"> Нажмите здесь, чтобы авторизоваться в HH.ru</a></p>
                    <p><a href="/nn">token</a></p>
                  </body>
                </html>
                `);
    }
    if (pathname === '/nn') {

        const code = parsedUrl.searchParams.get('code');
        const state = parsedUrl.searchParams.get('state');

        if (!code || state !== oauthState) {
            res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('Неверный код или state ' + code + ' ' + state);
            return;
        }
        try {

            const tokenData = await getAccessToken(code);

            await saveToken(tokenData);

            oauthState = null;


            res.writeHead(200, {
                "Content-Type": "text/html; charset=utf-8"
            });

            res.end(`
                 <html>
                 <body>
                     <h1>Токен успешно получен</h1>
                     <p>Действителен: ${tokenData.expires_in} секунд</p>
                 </body>
                 </html>
             `);


        } catch (e) {

            res.writeHead(500, {
                "Content-Type": "text/plain; charset=utf-8"
            });

            res.end(
                "Ошибка OAuth: " + e.message
            );

        }
    }
    if (req.method === "GET") {
        if (pathname === "/api/profile") {

            const user = await getUserBySession(req);
            if (!user) {
                res.writeHead(401, {
                    "Content-Type": "application/json"
                });

                res.end(JSON.stringify({
                    success: false,
                    redirect: "/authentication"
                }));
                return;
            }
            const connection = await getAwaitConnect();

            try {
                const sqlReg = loadSQL("./src/sql/user_profile/select.sql");
                const [userRows] = await connection.execute(sqlReg, [user.user_id]);
                if (userRows.length > 0) {
                    user.profile = userRows[0];
                } else {
                    user.profile = null;
                }
                const sqlPerm = loadSQL("./src/sql/user_permission/select_by_user_id.sql");
                const [permRows] = await connection.execute(sqlPerm, [user.user_id]);
                if (permRows.length > 0) {
                    user.permissions = permRows;
                } else {
                    user.permissions = [];
                }

                const sqlUsers = loadSQL("./src/sql/users/select.sql");
                const [usersRows] = await connection.execute(sqlUsers, [user.user_id]);
                if (usersRows.length > 0) {
                    user.users = usersRows;
                } else {
                    user.users = [];
                }
                const sqlRoles = loadSQL("./src/sql/roles/select.sql");
                const [rolesRows] = await connection.execute(sqlRoles, [user.user_id]);
                if (rolesRows.length > 0) {
                    user.roles = rolesRows;
                } else {
                    user.roles = [];
                }
                const sqlUserRole = loadSQL("./src/sql/user_role/select_by_user_id.sql");
                const [roles] = await connection.execute(sqlUserRole, [user.user_id]);

                const roleNames = roles.map(r => r.role_name);

                let finalRoles = roles;

                if (roleNames.includes("admin")) {
                    const sqlAllRoles = loadSQL("./src/sql/user_role/select.sql");
                    const [allRoles] = await connection.execute(sqlAllRoles);
                    finalRoles = allRoles;
                }

                user.user_role = finalRoles.length > 0 ? finalRoles : [];

            } catch (error) {
                res.writeHead(500, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({
                    error: error.message
                }));
                return;

            } finally {
                if (connection) connection.release();
            }
            res.writeHead(200, {
                "Content-Type": "application/json"
            });
            res.end(JSON.stringify(user));
            return
        }
        if (pathname === "/api/fabric_recipe/select") {

            const user = await getUserBySession(req);
            if (!user) {
                res.writeHead(401, {
                    "Content-Type": "application/json"
                });

                res.end(JSON.stringify({
                    success: false,
                    redirect: "/authentication"
                }));
                return;
            }
            const connection = await getAwaitConnect();
            try {
                const sqlFabricRecipe = loadSQL("./src/sql/fabric_recipe/select.sql");
                const [fabric_recipe] = await connection.execute(sqlFabricRecipe);
                if (fabric_recipe.length > 0) {
                    user.fabric_recipe = fabric_recipe;
                } else {
                    user.fabric_recipe = [];
                }
                const sqlReg = loadSQL("./src/sql/user_profile/select.sql");
                const [userRows] = await connection.execute(sqlReg, [user.user_id]);
                if (userRows.length > 0) {
                    user.profile = userRows[0];
                } else {
                    user.profile = null;
                }
                const sqlPerm = loadSQL("./src/sql/user_permission/select_by_user_id.sql");
                const [permRows] = await connection.execute(sqlPerm, [user.user_id]);
                if (permRows.length > 0) {
                    user.permissions = permRows;
                } else {
                    user.permissions = [];
                }

                //const sqlUsers = loadSQL("./src/sql/users/select.sql");
                //const [usersRows] = await connection.execute(sqlUsers, [user.user_id]);
                //if (usersRows.length > 0) {
                //    user.users = usersRows;
                //} else {
                //    user.users = [];
                //}
                //const sqlRoles = loadSQL("./src/sql/roles/select.sql");
                //const [rolesRows] = await connection.execute(sqlRoles, [user.user_id]);
                //if (rolesRows.length > 0) {
                //    user.roles = rolesRows;
                //} else {
                //    user.roles = [];
                //}
                //const sqlUserRole = loadSQL("./src/sql/user_role/select.sql");
                const sqlUserRole = loadSQL("./src/sql/user_role/select_by_user_id.sql");
                const [user_role] = await connection.execute(sqlUserRole, [user.user_id]);
                if (user_role.length > 0) {
                    user.user_role = user_role;
                } else {
                    user.user_role = [];
                }
            } catch (error) {
                res.writeHead(500, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({
                    error: error.message
                }));
                return;

            } finally {
                if (connection) connection.release();
            }
            res.writeHead(200, {
                "Content-Type": "application/json"
            });
            res.end(JSON.stringify(user));
            return
        }
        if (pathname === "/api/weaving_logs/select") {

            const user = await getUserBySession(req);
            if (!user) {
                res.writeHead(401, {
                    "Content-Type": "application/json"
                });

                res.end(JSON.stringify({
                    success: false,
                    redirect: "/authentication"
                }));
                return;
            }
            const connection = await getAwaitConnect();
            try {
                const sqlUserWeaver = loadSQL("./src/sql/weaving_logs/select.sql");
                const [user_productions] = await connection.execute(sqlUserWeaver, [user.user_id]);
                if (user_productions.length > 0) {
                    user.user_productions = user_productions;
                } else {
                    user.user_productions = [];
                }

                //const sqlFabricRecipe = loadSQL("./src/sql/fabric_recipe/select.sql");
                //const [fabric_recipe] = await connection.execute(sqlFabricRecipe);
                //if (fabric_recipe.length > 0) {
                //    user.fabric_recipe = fabric_recipe;
                //} else {
                //    user.fabric_recipe = [];
                //}
                const sqlReg = loadSQL("./src/sql/user_profile/select.sql");
                const [userRows] = await connection.execute(sqlReg, [user.user_id]);
                if (userRows.length > 0) {
                    user.profile = userRows[0];
                } else {
                    user.profile = null;
                }
                //const sqlPerm = loadSQL("./src/sql/user_permission/select_by_user_id.sql");
                //const [permRows] = await connection.execute(sqlPerm, [user.user_id]);
                //if (permRows.length > 0) {
                //    user.permissions = permRows;
                //} else {
                //    user.permissions = [];
                //}

                //const sqlUsers = loadSQL("./src/sql/users/select.sql");
                //const [usersRows] = await connection.execute(sqlUsers, [user.user_id]);
                //if (usersRows.length > 0) {
                //    user.users = usersRows;
                //} else {
                //    user.users = [];
                //}
                //const sqlRoles = loadSQL("./src/sql/roles/select.sql");
                //const [rolesRows] = await connection.execute(sqlRoles, [user.user_id]);
                //if (rolesRows.length > 0) {
                //    user.roles = rolesRows;
                //} else {
                //    user.roles = [];
                //}
                //const sqlUserRole = loadSQL("./src/sql/user_role/select.sql");
                //const sqlUserRole = loadSQL("./src/sql/user_role/select_by_user_id.sql");
                //const [user_role] = await connection.execute(sqlUserRole, [user.user_id]);
                //if (user_role.length > 0) {
                //    user.user_role = user_role;
                //} else {
                //    user.user_role = [];
                //}

            } catch (error) {
                res.writeHead(500, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({
                    error: error.message
                }));
                return;

            } finally {
                if (connection) connection.release();
            }
            res.writeHead(200, {
                "Content-Type": "application/json"
            });
            res.end(JSON.stringify(user));
            return
        }
        if (pathname.startsWith('/api')) {
            return handleApi(req, res, pathname);
            // Здесь обработка запроса к базе данных и возврат JSON
            // pathname оставляем как есть, не меняем

            //const base = path.basename(pathname);
            //console.log(base);
            //getTableColumns({ table: { name: "textile" } })
            //    .then(result => {
            //        res.setHeader('Content-Type', 'application/json');
            //        res.end(JSON.stringify(result));
            //    })
            //    .catch(error => {
            //        res.statusCode = 500;
            //        res.end(JSON.stringify({ error: error.message }));
            //        console.error(error);
            //    });
        } else {
            // Для остальных маршрутов — отдаём HTML страницы
            const parsedUrl = url.parse(req.url, true);
            console.log(parsedUrl.pathname);
            let pathname = parsedUrl.pathname;
            const route = pathname;
            let ext = path.extname(pathname);
            if (pathname !== "/" && pathname[pathname.length - 1] === "/") {
                res.writeHead(302, { Location: pathname.slice(0, -1) });
                res.end();
                return;
            }

            if (pathname === '/') {
                pathname = '/index.html';
                ext = '.html';
            } else if (!ext) {
                pathname += '.html';
                ext = '.html';
            }

            let filePath = path.join(process.cwd(), "/public", pathname);
            if (pathname === "/hh.json") {
                filePath = path.join(process.cwd(), "/public/models", pathname);
            }


            if (route === "/loom") {
                filePath = path.join(process.cwd(), "/public/interface", pathname);
            }
            if (route === "/weaver") {
                const user = await getUserBySession(req);

                if (!user) {
                    res.writeHead(302, {
                        Location: "/authentication"
                    });
                    res.end();
                    return;
                }
                /*********                                 *********/
                /********* check role app html render role *********/
                /*********                                 *********/
                const connection = await getAwaitConnect();
                try {
                    const sqlUserRole = loadSQL("./src/sql/user_role/select_by_user_id.sql");
                    const [user_role] = await connection.execute(sqlUserRole, [user.user_id]);
                    if (user_role.length > 0) {
                        if (user_role.map(i => i.role_name).includes("weaver")) {
                            //roleFile = path.join(process.cwd(), "public/forms/roles", "weaver.html");
                        }
                    }
                } catch (error) {
                    res.writeHead(500, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({
                        error: error.message
                    }));
                    return;

                } finally {
                    if (connection) connection.release();
                }



                filePath = path.join(process.cwd(), "/public/forms", pathname);
            }
            if (route === "/authentication") {
                filePath = path.join(process.cwd(), "/public/forms", pathname);
            }
            let roleFile = null;
            if (route === "/home") {
                const user = await getUserBySession(req);

                if (!user) {
                    res.writeHead(302, {
                        Location: "/authentication"
                    });
                    res.end();
                    return;
                }
                /*********                                 *********/
                /********* check role app html render role *********/
                /*********                                 *********/
                const connection = await getAwaitConnect();
                try {
                    const sqlUserRole = loadSQL("./src/sql/user_role/select_by_user_id.sql");
                    const [user_role] = await connection.execute(sqlUserRole, [user.user_id]);
                    if (user_role.length > 0) {
                        if (user_role.map(i => i.role_name).includes("weaver")) {
                            roleFile = path.join(process.cwd(), "public/forms/roles", "weaver.html");
                        }
                        if (user_role.map(i => i.role_name).includes("admin")) {
                            roleFile = path.join(process.cwd(), "public/forms/roles", "admin.html");
                        }
                    }
                } catch (error) {
                    res.writeHead(500, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({
                        error: error.message
                    }));
                    return;

                } finally {
                    if (connection) connection.release();
                }

                filePath = path.join(process.cwd(), "/public/forms", "profile.html");


                //const connection = await getAwaitConnect();
                //try {
                //    const sqlUserRole = loadSQL("./src/sql/user_role/select_by_user_id.sql");
                //    const [user_pore] = await connection.execute(sqlUserRole, [user.user_id]);

                //    if (user_pore.length > 0) {
                //        user.user_pore = user_pore;

                //        if (user_pore.map(i => i.role_name).includes("weaver"))
                //            filePath = path.join(process.cwd(), "/public/forms", "weaver.html");

                //    } else {
                //        user.user_pore = [];
                //    }

                //} catch (error) {

                //} finally {
                //    connection.release();
                //}
            }

            //res.writeHead(303, {
            //    "Content-Type": "application/json",
            //});

            //res.end(JSON.stringify({
            //    success: false,
            //    redirect: "/authentication",
            //    message: "Ошибка авторизации"
            //}));
            //filePath = path.join(process.cwd(), "/public/forms", "weaver.html");

            //if (pathname === "/n-n.html" || pathname === "/nnstyle.css" || pathname === "nn2-1.js" || pathname === "app.js") {
            //    filePath = path.join(process.cwd(), "/public/models", pathname);
            //}


            //let file = 'viewer.html';

            //if (req.url === '/writer') {
            //    file = 'writer.html';
            //    filePath = path.join(process.cwd(), "/public", file);
            //}


            if (pathname === "/n-n.html") {
                filePath = path.join(process.cwd(), "/public/models", pathname);
            }

            console.log(pathname);
            console.log({ read: filePath });
            fs.exists(filePath, function (exists, err) {
                if (!exists || !MIMETYPES[ext]) {
                    console.log({ path: filePath });
                    console.log("File does not exist: " + pathname);
                    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                    res.end(`<html>
            <head><title>Успешно!</title></head>
            <body>
              <pre>read file<br>${filePath}</pre>
              <pre>${pathname}</pre>
              <pre>route</pre>
              <pre>${route}</pre>
            </body>
            </html>`);
                    return;
                }


                const requestId = crypto.randomUUID();
                res.setHeader('X-Request-Id', requestId);

                /** asp mimic */
                res.setHeader('Server', 'Microsoft-IIS/10.0');
                res.setHeader('X-Powered-By', 'ASP.NET');
                res.setHeader('X-AspNet-Version', '4.0.30319');
                res.setHeader('X-AspNetMvc-Version', '5.2');

                res.setHeader('X-OWA-Version', '15.0.1497.2');
                res.setHeader('X-FEServer', 'EXCH01');
                res.setHeader('X-BackendServer', 'EXCH02');
                res.setHeader('X-CalculatedBETarget', 'exch02.domain.local');
                res.setHeader('X-CalculatedFETarget', 'exch01.domain.local');
                res.setHeader('X-DiagInfo', 'EXCH01');
                res.setHeader('X-BEServer', 'EXCH02');
                /** asp mimic */

                res.setHeader('X-Spam-Status', 'No, score=-0.0 required=5.0 tests=BAYES_50,SPF_PASS autolearn=ham');
                res.setHeader('X-Spam-Level', '');
                res.setHeader('X-Spam-Flag', 'NO');
                res.setHeader('X-Virus-Scanned', 'amavisd-new at mail.example.com');
                res.setHeader('X-Antivirus', 'ClamAV');

                res.setHeader('Content-Security-Policy',
                    "default-src 'self'; script-src 'self' 'unsafe-inline' https:; " +
                    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: https:; " +
                    "font-src 'self' data: https://fonts.gstatic.com; connect-src 'self' https:; frame-ancestors 'self'; " +
                    "base-uri 'self'; form-action 'self';"
                );
                res.setHeader('X-Mailru-Msgtype', 'mail');
                res.setHeader('X-Priority', '3');

                res.setHeader('server', 'nginx/1.28.0');
                res.setHeader('X-Content-Type-Options', 'nosniff');
                res.setHeader('X-Frame-Options', 'SAMEORIGIN');

                res.setHeader('X-XSS-Protection', '1; mode=block; report=https://cspreport.mail.ru/xxssprotection');

                res.setHeader('X-Host', '26.lf.home-release.rc.mrucl.ru');
                res.setHeader("Content-Type", MIMETYPES[ext]);

                const startTime = process.hrtime();
                const originalEnd = res.end;
                res.end = function (chunk, encoding, callback) {
                    const diff = process.hrtime(startTime);
                    const elapsedSec = diff[0] + diff[1] / 1e9;
                    this.setHeader('X-Etime', elapsedSec.toFixed(3));
                    originalEnd.call(this, chunk, encoding, callback);
                };


                console.log(filePath);
                //const fileStream = fs.createReadStream(filePath);
                //fileStream.pipe(res);
                fs.readFile(filePath, "utf8", (err, html) => {
                    if (err) {
                        res.writeHead(500);
                        res.end();
                        return
                    }
                    if (roleFile) {
                        const roleHtml = fs.readFileSync(roleFile, "utf8");

                        html = html.replace(
                            "<!-- ROLE_CONTENT -->",
                            roleHtml
                        );
                    }
                    res.statusCode = 200;
                    res.end(html);
                });
            });
            // Здесь отдаём статический файл из файловой системы
        }
    }
    //    if (req.url === "/cli") {
    //        const clientProfile_server = {
    //            ip: req.headers["x-forwarded-for"] || req.socket.remoteAddress,
    //            cfIp: req.headers["cf-connecting-ip"],
    //            realIp: req.headers["x-real-ip"],
    //            xForwardedFor: req.headers["x-forwarded-for"],
    //            xForwardedHost: req.headers["x-forwarded-host"],
    //            xForwardedProto: req.headers["x-forwarded-proto"],
    //            xForwardedPort: req.headers["x-forwarded-port"],

    //            userAgent: req.headers["user-agent"],
    //            language: req.headers["accept-language"],
    //            encoding: req.headers["accept-encoding"],
    //            accept: req.headers["accept"],
    //            acceptCharset: req.headers["accept-charset"],
    //            acceptLanguage: req.headers["accept-language"],
    //            connection: req.headers["connection"],
    //            host: req.headers["host"],

    //            referer: req.headers["referer"],
    //            origin: req.headers["origin"],

    //            dnt: req.headers["dnt"],
    //            upgradeInsecureRequests: req.headers["upgrade-insecure-requests"],
    //            secFetchSite: req.headers["sec-fetch-site"],
    //            secFetchMode: req.headers["sec-fetch-mode"],
    //            secFetchUser: req.headers["sec-fetch-user"],
    //            secFetchDest: req.headers["sec-fetch-dest"],

    //            secChUa: req.headers["sec-ch-ua"],
    //            secChUaPlatform: req.headers["sec-ch-ua-platform"],
    //            secChUaMobile: req.headers["sec-ch-ua-mobile"],
    //            secChUaArch: req.headers["sec-ch-ua-arch"],
    //            secChUaModel: req.headers["sec-ch-ua-model"],
    //            secChUaFullVersion: req.headers["sec-ch-ua-full-version"],
    //            secChUaFullVersionList: req.headers["sec-ch-ua-full-version-list"],

    //            cookie: req.headers["cookie"],

    //            tls: {
    //                encrypted: req.socket.encrypted,
    //                protocol: req.socket.getProtocol?.(),
    //                cipher: req.socket.getCipher?.(),
    //                alpnProtocol: req.socket.alpnProtocol,
    //                servername: req.socket.servername,
    //            },

    //            socket: {
    //                remoteAddress: req.socket.remoteAddress,
    //                remotePort: req.socket.remotePort,
    //                localAddress: req.socket.localAddress,
    //                localPort: req.socket.localPort,
    //                bytesRead: req.socket.bytesRead,
    //                bytesWritten: req.socket.bytesWritten,
    //                timeout: req.socket.timeout,
    //            },

    //            proxy: {
    //                via: req.headers["via"],
    //                forwarded: req.headers["forwarded"],
    //                realIp: req.headers["x-real-ip"],
    //                clusterClientIp: req.headers["x-cluster-client-ip"],
    //                trueClientIp: req.headers["true-client-ip"],
    //            },

    //            method: req.method,
    //            url: req.url,
    //            httpVersion: req.httpVersion,

    //            timestamp: Date.now(),
    //        };
    //        let ContentType = {};
    //        ContentType.textPlain = {
    //            "Content-Type": "text/plain"
    //        }
    //        ContentType.json = {
    //            "Content-Type": "application/json"
    //        }
    //        ContentType.html = {
    //            "Content-Type": "text/html"
    //        }

    //        res.writeHead(200, ContentType.html);
    //        res.end(`
    //<html>
    //<body>
    //<script defer>
    //    const profileServer = ${JSON.stringify(clientProfile_server)};
    //    console.log(profileServer);
    //    (async () => {
    //    let clientProfile = {
    //  // =========================
    //  // BASIC BROWSER INFO
    //  // =========================
    //  userAgent: navigator.userAgent,
    //  platform: navigator.platform,
    //  language: navigator.language,
    //  languages: navigator.languages,
    //  cookieEnabled: navigator.cookieEnabled,
    //  doNotTrack: navigator.doNotTrack,

    //  // =========================
    //  // HARDWARE / DEVICE
    //  // =========================
    //  hardwareConcurrency: navigator.hardwareConcurrency,
    //  deviceMemory: navigator.deviceMemory,
    //  maxTouchPoints: navigator.maxTouchPoints,

    //  // =========================
    //  // SCREEN / DISPLAY
    //  // =========================
    //  screen: {
    //    width: screen.width,
    //    height: screen.height,
    //    availWidth: screen.availWidth,
    //    availHeight: screen.availHeight,
    //    colorDepth: screen.colorDepth,
    //    pixelDepth: screen.pixelDepth,
    //    orientation: screen.orientation?.type,
    //  },

    //  // =========================
    //  // WINDOW / VIEWPORT
    //  // =========================
    //  viewport: {
    //    innerWidth: window.innerWidth,
    //    innerHeight: window.innerHeight,
    //    outerWidth: window.outerWidth,
    //    outerHeight: window.outerHeight,
    //    devicePixelRatio: window.devicePixelRatio,
    //  },

    //  // =========================
    //  // TIMEZONE / LOCALE
    //  // =========================
    //  timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    //  timezoneOffset: new Date().getTimezoneOffset(),

    //  locale: Intl.DateTimeFormat().resolvedOptions().locale,

    //  // =========================
    //  // AUDIO FINGERPRINT (WebAudio)
    //  // =========================
    //  audioFingerprint: await (async () => {
    //    try {
    //      const ctx = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 44100, 44100);
    //      const osc = ctx.createOscillator();
    //      const comp = ctx.createDynamicsCompressor();

    //      osc.type = "triangle";
    //      osc.frequency.value = 10000;

    //      osc.connect(comp);
    //      comp.connect(ctx.destination);

    //      osc.start(0);
    //      const buffer = await ctx.startRendering();

    //      let sum = 0;
    //      for (let i = 0; i < buffer.length; i++) {
    //        sum += buffer.getChannelData(0)[i];
    //      }

    //      return sum.toString();
    //    } catch {
    //      return null;
    //    }
    //  })(),

    //  // =========================
    //  // CANVAS FINGERPRINT
    //  // =========================
    //  canvasFingerprint: (() => {
    //    try {
    //      const canvas = document.createElement("canvas");
    //      const ctx = canvas.getContext("2d");

    //      ctx.textBaseline = "top";
    //      ctx.font = "14px Arial";
    //      ctx.fillText("fingerprint", 2, 2);

    //      return canvas.toDataURL();
    //    } catch {
    //      return null;
    //    }
    //  })(),

    //  // =========================
    //  // WEBGL FINGERPRINT
    //  // =========================
    //  webgl: (() => {
    //    try {
    //      const canvas = document.createElement("canvas");
    //      const gl = canvas.getContext("webgl") || canvas.getContext("experimental-webgl");

    //      if (!gl) return null;

    //      const debugInfo = gl.getExtension("WEBGL_debug_renderer_info");

    //      return {
    //        vendor: gl.getParameter(gl.VENDOR),
    //        renderer: gl.getParameter(gl.RENDERER),
    //        unmaskedVendor: debugInfo
    //          ? gl.getParameter(debugInfo.UNMASKED_VENDOR_WEBGL)
    //          : null,
    //        unmaskedRenderer: debugInfo
    //          ? gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL)
    //          : null,
    //      };
    //    } catch {
    //      return null;
    //    }
    //  })(),

    //  // =========================
    //  // CLIENT HINTS (MODERN BROWSERS)
    //  // =========================
    //  clientHints: {
    //    ua: navigator.userAgentData?.brands,
    //    mobile: navigator.userAgentData?.mobile,
    //    platform: navigator.userAgentData?.platform,
    //  },

    //  // =========================
    //  // NAVIGATION / REFERRER
    //  // =========================
    //  referrer: document.referrer,
    //  url: location.href,

    //  // =========================
    //  // STORAGE CAPABILITIES
    //  // =========================
    //  storage: {
    //    localStorage: (() => {
    //      try {
    //        return !!window.localStorage;
    //      } catch {
    //        return false;
    //      }
    //    })(),
    //    sessionStorage: (() => {
    //      try {
    //        return !!window.sessionStorage;
    //      } catch {
    //        return false;
    //      }
    //    })(),
    //  },

    //  // =========================
    //  // BROWSER FEATURES DETECTION
    //  // =========================
    //  features: {
    //    webgl: !!window.WebGLRenderingContext,
    //    webgl2: !!window.WebGL2RenderingContext,
    //    websockets: "WebSocket" in window,
    //    serviceWorker: "serviceWorker" in navigator,
    //    notifications: "Notification" in window,
    //    permissions: !!navigator.permissions,
    //  },

    //  // =========================
    //  // PERFORMANCE SIGNALS
    //  // =========================
    //  performance: {
    //    memory: performance.memory
    //      ? {
    //          jsHeapSizeLimit: performance.memory.jsHeapSizeLimit,
    //          totalJSHeapSize: performance.memory.totalJSHeapSize,
    //          usedJSHeapSize: performance.memory.usedJSHeapSize,
    //        }
    //      : null,
    //  },
    //};
    //    console.log(clientProfile);
    //    })();
    //</script>
    //</body>
    //</html>
    //`);
    //    }
    if (req.url === "/app") {
        if (req.method === "POST") {
            let chunks = [];
            req.on("data", (chunk) => {
                chunks.push(chunk);
            }).on("end", async () => {
                try {
                    if (chunks.length === 0)
                        throw new Error("Empty request body");
                    const buffer = Buffer.concat(chunks);
                    const parsedBody = JSON.parse(buffer);
                    console.log("Received data:", parsedBody);

                    let action;
                    let data;

                    if (Array.isArray(parsedBody)) {
                        // this array
                        data = {};
                        parsedBody.forEach(item => {
                            if (item && item.key !== undefined) {
                                data[item.key] = item.value;
                            }
                        });

                        action = data.action || "processData";

                    } else if (parsedBody && typeof parsedBody === "object") {
                        // this object
                        data = parsedBody;

                        if (!parsedBody.action)
                            throw new Error("The 'action' field is missing from the request");

                        action = parsedBody.action;
                    } else {
                        throw new Error("Invalid data format");
                    }

                    if (typeof functionDB[action] !== "function") {
                        throw new Error(`Function '${action}' not found`);
                    }
                    console.log("Pre function data:", data);

                    let connection;
                    try {
                        const profile = {
                            ip: req.headers["x-forwarded-for"] || req.socket.remoteAddress,
                            userAgent: req.headers["user-agent"],
                            language: req.headers["accept-language"]
                        };
                        const headers = req.headers;

                        const profileMax = {
                            ip: req.headers["x-forwarded-for"] || req.socket.remoteAddress,

                            userAgent: headers["user-agent"],
                            language: headers["accept-language"],

                            referer: headers["referer"],
                            origin: headers["origin"],

                            accept: headers["accept"],
                            encoding: headers["accept-encoding"],
                            connection: headers["connection"],

                            host: headers["host"],
                            dnt: headers["dnt"],
                        };
                        connection = await getAwaitConnect();
                        const sql = loadSQL("./src/sql/endpoint/insert.sql");
                        await connection.execute(sql, [
                            endpoint,
                            profile.ip,
                            profile.userAgent,
                            profile.language
                        ]);
                    } catch (e) {
                    } finally {
                        if (connection) {
                            connection.release();
                            console.log("Соединение возвращено.");
                        }
                    }
                    functionDB[action](data)
                        .then((resolve) => JSON.stringify(resolve))
                        .then((resolve) => res.end(resolve))
                        .catch(error => {
                            res.end(error.message);
                            console.log("Er", error);
                        });
                } catch (error) {
                    res.writeHead(400, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({
                        error: error.message,
                        status: 'error'
                    }));
                    console.error("Ошибка обработки запроса:", error);

                }
            }).on("error", (error) => {
                res.writeHead(500, { "Content-Type": "application/json" });
                res.end(JSON.stringify({
                    error: 'Internal server error',
                    status: 'error'
                }));
                console.error("Flow error:", error);
            });
        }
    } else if (req.method === "POST") {
        if (pathname.startsWith('/api/login')) {
            let chunks = [];

            req.on("data", (chunk) => {
                chunks.push(chunk);
            });
            req.on("end", async () => {

                const connection = await getAwaitConnect();
                try {

                    const buffer = Buffer.concat(chunks);
                    const raw = buffer.toString().trim();
                    if (!raw) throw new Error("Empty body");
                    const data = JSON.parse(raw);

                    let user = new Object();
                    user.login = data.login;

                    const profile = {
                        login: user.login,
                        ip: req.headers["x-forwarded-for"] || req.socket.remoteAddress,
                        userAgent: req.headers["user-agent"],
                        language: req.headers["accept-language"],
                        timestamp: new Date().toISOString()
                    };

                    // login
                    const sqlLogin = loadSQL("./src/sql/login/select.sql");
                    const [rows] = await connection.execute(sqlLogin, [user.login]);
                    if (!rows.length) {
                        user.password_hash = await bcrypt.hash(data.password, 12);

                        const sqlReg = loadSQL("./src/sql/login/insert.sql");
                        const [result] = await connection.execute(sqlReg, [user.login, user.password_hash]);

                        user.user_id = result.insertId;
                    } else {
                        const success = await bcrypt.compare(data.password, rows[0].password_hash);

                        if (!success) {
                            res.end(JSON.stringify({
                                success: false,
                                message: "Wrong password"
                            }));
                            return
                        }
                        //user = {
                        user.user_id = rows[0].user_id;
                        user.login = rows[0].login;
                        user.password_hash = rows[0].password_hash;
                        //};
                    }
                    const sessionId = crypto.randomBytes(32).toString("hex");
                    const sqlUserSession = loadSQL("./src/sql/user_session/insert.sql");
                    await connection.execute(sqlUserSession, [sessionId, user.user_id, profile.ip, profile.userAgent]);
                    console.log("Соединение возвращено.");
                    // редирект на home
                    res.writeHead(200, {
                        "Content-Type": "application/json",
                        "Set-Cookie": [
                            `session_id=${sessionId}; HttpOnly; Secure; Path=/; Max-Age=86400; SameSite=Lax`
                        ]
                    });

                    res.end(JSON.stringify({
                        success: true,
                        redirect: "/home",
                        message: "Авторизация выполнена"
                    }));
                    return
                } catch (error) {

                    res.writeHead(400, {
                        "Content-Type": "application/json"
                    });

                    res.end(JSON.stringify({
                        success: false,
                        message: "Ошибка JSON",
                        error: error.message,
                        msg: msg
                    }));
                    return;
                } finally {
                    if (connection) connection.release();
                }
            });
            return;
        } else if (pathname.startsWith("/api/session/quit")) {

            const connection = await getAwaitConnect();
            try {
                const cookies = Object.fromEntries(
                    (req.headers.cookie || "")
                        .split(";")
                        .filter(Boolean)
                        .map(x => x.trim().split("="))
                );

                const sessionId = cookies.session_id;

                if (!sessionId) {
                    res.writeHead(200, {
                        "Set-Cookie": "session_id=; HttpOnly; Path=/; Max-Age=0",
                        "Content-Type": "application/json"
                    });

                    res.end(JSON.stringify({
                        success: true,
                        redirect: "/authentication"
                    }));
                    return;
                }
                const sqlDelete = loadSQL("./src/sql/user_session/delete.sql");
                await connection.execute(sqlDelete, [sessionId]);


                res.writeHead(200, {
                    "Set-Cookie": "session_id=; HttpOnly; Path=/; Max-Age=0",
                    "Content-Type": "application/json"
                });

                res.end(JSON.stringify({
                    success: true,
                    redirect: "/authentication"
                }));
                return
            } catch (error) {

                res.writeHead(500, {
                    "Content-Type": "application/json"
                });

                res.end(JSON.stringify({
                    success: false,
                    error: error.message
                }));
                return;
            } finally {
                if (connection) connection.release();
            }
            return
        } else if (pathname.startsWith("/api/users/role/insert")) {

            const actor = await getUserBySession(req);
            if (!actor) {
                res.writeHead(302, {
                    Location: "/authentication"
                });

                res.end();
                return
            }
            const hasPermission = await checkPermission(actor.user_id, "users.update");
            if (!hasPermission) {
                res.writeHead(200, {
                    "Content-Type": "application/json"
                })
                //res.writeHead(403);
                //res.writeHead(200, {
                //    "Content-Type": "application/json"
                //});
                res.end(JSON.stringify({
                    success: false,
                    user: actor,
                    message: "Permission denied"
                }));
                return
            }

            let chunks = [];

            req.on("data", (chunk) => {
                chunks.push(chunk);
            });
            req.on("end", async () => {

                const connection = await getAwaitConnect();
                try {

                    const buffer = Buffer.concat(chunks);
                    const raw = buffer.toString().trim();
                    if (!raw) throw new Error("Empty body");
                    const data = JSON.parse(raw);
                    const user = {};
                    user.user_id = data.user_id;
                    if (actor.user_id == user.user_id) throw new Error("Изменять свою роль нельзя");
                    user.role_id = data.role_id;


                    const sqlReg = loadSQL("./src/sql/user_role/insert.sql");
                    const [result] = await connection.execute(sqlReg, [user.user_id, user.role_id]);

                    const sqlUserRole = loadSQL("./src/sql/user_role/select.sql");
                    const [user_role] = await connection.execute(sqlUserRole);
                    if (user_role.length > 0) {
                        user.user_role = user_role;
                    } else {
                        user.user_role = [];
                    }

                    res.writeHead(200, {
                        "Content-Type": "application/json"
                    });

                    //res.end(JSON.stringify({
                    //    success: true,
                    //    result: result,
                    //    user: user,
                    //    data: data,
                    //    message: "Данные изменены"
                    //}));
                    user.message = "Данные изменены";
                    user.success = true;
                    res.end(JSON.stringify(user));
                    return
                } catch (error) {

                    res.writeHead(400, {
                        "Content-Type": "application/json"
                    });

                    res.end(JSON.stringify({
                        success: false,
                        error: error.message
                    }));
                    return;
                } finally {
                    if (connection) connection.release();
                }
            })
            return;


        } else if (pathname.startsWith("/api/users/role/delete")) {

            const actor = await getUserBySession(req);
            if (!actor) {
                res.writeHead(302, {
                    Location: "/authentication"
                });

                res.end();
                return
            }
            const hasPermission = await checkPermission(actor.user_id, "users.delete");
            if (!hasPermission) {
                res.writeHead(200, {
                    "Content-Type": "application/json"
                })
                //res.writeHead(403);
                //res.writeHead(200, {
                //    "Content-Type": "application/json"
                //});
                res.end(JSON.stringify({
                    success: false,
                    user: actor,
                    message: "Permission denied"
                }));
                return
            }

            let chunks = [];

            req.on("data", (chunk) => {
                chunks.push(chunk);
            });
            req.on("end", async () => {

                const connection = await getAwaitConnect();
                try {

                    const buffer = Buffer.concat(chunks);
                    const raw = buffer.toString().trim();
                    if (!raw) throw new Error("Empty body");
                    const data = JSON.parse(raw);
                    const user = {};
                    user.user_id = data.user_id;
                    if (actor.user_id == user.user_id) throw new Error("Удалить у себя роль нельзя");
                    user.role_id = data.role_id;


                    const sqlReg = loadSQL("./src/sql/user_role/delete.sql");
                    const [result] = await connection.execute(sqlReg, [user.user_id, user.role_id]);

                    const sqlUserRole = loadSQL("./src/sql/user_role/select.sql");
                    const [user_role] = await connection.execute(sqlUserRole);
                    if (user_role.length > 0) {
                        user.user_role = user_role;
                    } else {
                        user.user_role = [];
                    }

                    res.writeHead(200, {
                        "Content-Type": "application/json"
                    });

                    //res.end(JSON.stringify({
                    //    success: true,
                    //    result: result,
                    //    user: user,
                    //    data: data,
                    //    message: "Данные изменены"
                    //}));
                    user.message = "Данные изменены";
                    user.success = true;
                    res.end(JSON.stringify(user));
                    return
                } catch (error) {

                    res.writeHead(400, {
                        "Content-Type": "application/json"
                    });

                    res.end(JSON.stringify({
                        success: false,
                        error: error.message
                    }));
                    return;
                } finally {
                    if (connection) connection.release();
                }
            })
            return;


        } else if (pathname.startsWith("/api/profile/insert")) {

            const user = await getUserBySession(req);

            if (!user) {
                res.writeHead(302, {
                    Location: "/authentication"
                });

                res.end();
                return
            }
            let chunks = [];

            req.on("data", (chunk) => {
                chunks.push(chunk);
            });
            req.on("end", async () => {

                const connection = await getAwaitConnect();
                try {

                    const buffer = Buffer.concat(chunks);
                    const raw = buffer.toString().trim();
                    if (!raw) throw new Error("Empty body");
                    const data = JSON.parse(raw);

                    user.fio = data.fio;
                    user.birthDate = data.birthDate;
                    const sqlReg = loadSQL("./src/sql/user_profile/insert.sql");
                    const [result] = await connection.execute(sqlReg, [user.user_id, user.fio, user.birthDate]);


                    res.writeHead(200, {
                        "Content-Type": "application/json"
                    });

                    res.end(JSON.stringify({
                        success: true,
                        result: result,
                        user: user,
                        message: "Данные изменены"
                    }));
                    return
                } catch (error) {

                    res.writeHead(400, {
                        "Content-Type": "application/json"
                    });

                    res.end(JSON.stringify({
                        success: false,
                        error: error.message
                    }));
                    return;
                } finally {
                    if (connection) connection.release();
                }
            })
            return;
        } else if (pathname.startsWith("/api/weaving_logs/insert")) {

            const user = await getUserBySession(req);

            if (!user) {
                res.writeHead(302, {
                    Location: "/authentication"
                });

                res.end();
                return
            }
            let chunks = [];

            req.on("data", (chunk) => {
                chunks.push(chunk);
            });
            req.on("end", async () => {

                const connection = await getAwaitConnect();
                try {

                    const buffer = Buffer.concat(chunks);
                    const raw = buffer.toString().trim();
                    if (!raw) throw new Error("Empty body");
                    const data = JSON.parse(raw);



                    const sqlWeavingLogs = loadSQL("./src/sql/weaving_logs/insert.sql");
                    const [weaving_logs] = await connection.execute(sqlWeavingLogs,
                        [
                            user.user_id,
                            new Date(data.dateTime).toISOString().slice(0, 10),
                            Number(data.smena),
                            Number(data.loom),
                            Number(data.recipe),
                            Number(data.product)
                        ]);
                    if (weaving_logs.length > 0) {
                        user.weaving_logs = weaving_logs;
                    } else {
                        user.weaving_logs = [];
                    }

                    res.writeHead(200, {
                        "Content-Type": "application/json"
                    });

                    res.end(JSON.stringify({
                        success: true,
                        result: weaving_logs,
                        user: user,
                        message: "Информация добавлена"
                    }));
                    return
                } catch (error) {

                    res.writeHead(400, {
                        "Content-Type": "application/json"
                    });

                    res.end(JSON.stringify({
                        success: false,
                        error: error.message
                    }));
                    return;
                } finally {
                    if (connection) connection.release();
                }
            })
            return;
        } else if (pathname.startsWith("/api/weaving_logs/select")) {
            const user = await getUserBySession(req);

            if (!user) {
                res.writeHead(302, {
                    Location: "/authentication"
                });

                res.end();
                return
            }
            const connection = await getAwaitConnect();
            try {

                const buffer = Buffer.concat(chunks);
                const raw = buffer.toString().trim();
                if (!raw) throw new Error("Empty body");
                const data = JSON.parse(raw);

                const sqlUserWeaver = loadSQL("./src/sql/weaving_logs/select.sql");
                const [user_productions] = await connection.execute(sqlUserWeaver, [user.user_id]);
                if (user_productions.length > 0) {
                    user.user_productions = user_productions;
                } else {
                    user.user_productions = [];
                }
                res.writeHead(200, {
                    "Content-Type": "application/json"
                });
                res.end(JSON.stringify({
                    success: true,
                    result: user_productions,
                    user: user,
                    message: "Информация добавлена"
                }));
                return
            } catch (error) {
                res.writeHead(400, {
                    "Content-Type": "application/json"
                });

                res.end(JSON.stringify({
                    success: false,
                    error: error.message
                }));
                return;
            } finally {
                if (connection) connection.release();
            }
        } else {
            res.writeHead(404);
            res.end("Not Found");
        }
    } else if (req.url === "/api/tape/insert") {
        if (req.method === "POST") {
            let chunks = [];

            req.on("data", (chunk) => {
                chunks.push(chunk);
            });

            req.on("end", async () => {
                let connection;

                try {
                    if (chunks.length === 0) {
                        throw new Error("Empty request body");
                    }

                    const buffer = Buffer.concat(chunks);
                    const raw = buffer.toString().trim();
                    if (!raw) throw new Error("Empty body");
                    const data = JSON.parse(raw);
                    console.log("Received:", data);

                    const { density_id, length, diameter } = data;

                    // простая валидация
                    if (!density_id || !length || !diameter) {
                        throw new Error("Missing fields");
                    }

                    const query = `
                        INSERT INTO tape_knowledge (density_id, length, diameter)
                        SELECT id, ?, ?
                        FROM tape_density
                        WHERE density = ?
                        `;

                    connection = await getAwaitConnect();

                    const [result] = await connection.execute(query, [
                        density,
                        length,
                        diameter
                    ]);

                    res.writeHead(200, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({
                        success: true,
                        insertId: result.insertId
                    }));

                } catch (error) {
                    console.error("Ошибка:", error);

                    res.writeHead(400, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({
                        error: error.message
                    }));

                } finally {
                    if (connection) {
                        connection.release();
                        console.log("Соединение закрыто");
                    }
                }
            });

            req.on("error", (error) => {
                console.error("Stream error:", error);

                res.writeHead(500, { "Content-Type": "application/json" });
                res.end(JSON.stringify({
                    error: "Internal server error"
                }));
            });
        } else { }
    } else {
        if (req.method === "POST") {
            let body = [];
            req.on("data", (chunk) => {
                body.push(chunk);
            }).on("end", () => {
                body = Buffer.concat(body)
                //if (body != "") {
                body = JSON.parse(body);
                console.log(body);

                functionDB[body.action](body)
                    .then((resolve) => JSON.stringify(resolve))
                    .then((resolve) => res.end(resolve))
                    .catch(error => {
                        res.end(error.message)
                        console.log(error);
                    })
            });
        }
    }
});