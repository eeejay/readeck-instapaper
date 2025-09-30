"use strict";

const OAuth = require('node-oauth1')

const INSTAPAPER_CONSUMER_KEY = process.env["INSTAPAPER_CONSUMER_KEY"];
const INSTAPAPER_CONSUMER_SECRET = process.env["INSTAPAPER_CONSUMER_SECRET"];
const INSTAPAPER_USER = process.env["INSTAPAPER_USER"];
const INSTAPAPER_PASSWORD = process.env["INSTAPAPER_PASSWORD"];
const READECK_TOKEN = process.env["READECK_TOKEN"];
const READECK_URI = process.env["READECK_URI"];

class Readeck {
    BOOKMARKS_URL = `${READECK_URI}/api/bookmarks?limit=10`;
    BOOKMARK_URL = `${READECK_URI}/api/bookmarks/`;
    async get_bookmarks() {
        let response = await this._fetch(this.BOOKMARKS_URL);
        let bookmarks = await response.json();
        bookmarks = bookmarks.filter(b => !b.labels.includes("instapaper"));
        for (const bookmark of bookmarks) {
            if (!bookmark.has_article) {
                continue;
            }
            response = await this._fetch(`${bookmark.href  }/article`);
            bookmark.content = await response.text();
            bookmark.new_url = this.BOOKMARK_URL + bookmark.id;
        }

        return bookmarks;
    }

    async label_bookmark(id, label) {
        const response = await this._fetch(
            this.BOOKMARK_URL + id,
            "PATCH",
            JSON.stringify({
                add_labels: [label]
            })
        );
        return response.status == 200;
    }

    _fetch(url, method = "GET", body = null) {
        const headers = {
            "Authorization": `Bearer ${READECK_TOKEN}`,
            "content-type": "application/json"
        };
        return fetch(url, {
            method,
            headers,
            body
        });
    }

}

class Instapaper {
    constructor() {
        this.accessor = {
            consumerKey: INSTAPAPER_CONSUMER_KEY,
            consumerSecret: INSTAPAPER_CONSUMER_SECRET
        }
    }

    async authenticate() {
        const response = await this._fetch("https://www.instapaper.com/api/1/oauth/access_token", {
            x_auth_username: INSTAPAPER_USER,
            x_auth_password: INSTAPAPER_PASSWORD,
            x_auth_mode: 'client_auth'
        });
        const params = new URLSearchParams(await response.text());
        this.accessor["token"] = params.get("oauth_token");
        this.accessor["tokenSecret"] = params.get("oauth_token_secret");
    }



    async add_bookmark(url, title, description, content) {
        const response = await this._fetch(
            "https://www.instapaper.com/api/1/bookmarks/add", {
                url,
                title,
                description,
                content,
                tags: [{
                    name: "Readeck"
                }]
            });
        return (await response.json())[0].bookmark_id;
    }

    _fetch(url, parameters) {
        const message = {
            action: url,
            method: "POST",
            parameters
        }

        OAuth.completeRequest(message, this.accessor)
        return fetch(message.action, {
            method: "POST",
            headers: {
                "Content-Type": "application/x-www-form-urlencoded"
            },
            body: new URLSearchParams(message.parameters)
        });
    }
}

async function main() {
    const instapaper = new Instapaper();
    await instapaper.authenticate();

    const readeck = new Readeck();

    const bookmarks = await readeck.get_bookmarks();
    for (const bookmark of bookmarks) {
        const content = `<div dir="${bookmark.text_direction}" lang="${bookmark.lang}">${bookmark.content}</div>`;
        const instapaper_bookmark_id = await instapaper.add_bookmark(bookmark.href, bookmark.title, bookmark.description, content);
        console.log(instapaper_bookmark_id);
        await readeck.label_bookmark(bookmark.id, "instapaper");
    }
}

main();