const express = require('express');
const axios = require('axios');
const Database = require('better-sqlite3');
const db = new Database('database.sqlite');

const app = express();
app.set('view engine', 'ejs');
app.use(express.urlencoded({ extended: true })); // To handle comment submissions

// Initialize Database Table for Comments
db.prepare(`
    CREATE TABLE IF NOT EXISTS comments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        anime_id INTEGER,
        text TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
`).run();

// Initialize Database Table for Discussion Posts
db.prepare(`
    CREATE TABLE IF NOT EXISTS threads (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT,
        content TEXT,
        author TEXT DEFAULT 'Anonymous',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
`).run();

// HOME PAGE - Anime Grid (Fetching Seasonal Anime)
app.get('/', async (req, res) => {
    try {
        const response = await axios.get('https://api.jikan.moe/v4/seasons/now');
        res.render('index', { animes: response.data.data });
    } catch (error) {
        res.send("Error loading anime list.");
    }
});

// ANIME INFO PAGE
app.get('/anime/:id', async (req, res) => {
    const animeId = req.params.id;
    try {
        const response = await axios.get(`https://api.jikan.moe/v4/anime/${animeId}`);
        const comments = db.prepare('SELECT * FROM comments WHERE anime_id = ? ORDER BY created_at DESC').all(animeId);
        
        res.render('anime-info', { 
            anime: response.data.data, 
            comments: comments 
        });
    } catch (error) {
        res.send("Error loading anime details.");
    }
});

// POST COMMENT
app.post('/comment/:id', (req, res) => {
    const insert = db.prepare('INSERT INTO comments (anime_id, text) VALUES (?, ?)');
    insert.run(req.params.id, req.body.comment);
    res.redirect(`/anime/${req.params.id}`);
});

app.listen(3000, () => console.log('Server started on port 3000'));

// Helper to group anime by day
function groupByDay(data) {
    return data.reduce((acc, anime) => {
        const day = anime.broadcast.day || 'Other';
        if (!acc[day]) acc[day] = [];
        acc[day].push(anime);
        return acc;
    }, {});
}

app.get('/schedule', async (req, res) => {
    try {
        // Fetching the full schedule
        const response = await axios.get('https://api.jikan.moe/v4/schedules');
        const groupedSchedule = groupByDay(response.data.data);
        
        // Passing the grouped data to the view
        res.render('schedule', { schedule: groupedSchedule });
    } catch (error) {
        res.status(500).send("Error fetching schedule.");
    }
});

// SEARCH PAGE
app.get('/search', async (req, res) => {
    const query = req.query.q; // Get the search term from the URL
    if (!query) return res.redirect('/');

    try {
        // Fetch search results from Jikan API
        const response = await axios.get(`https://api.jikan.moe/v4/anime`, {
            params: { q: query, limit: 20 }
        });
        
        res.render('search-results', { 
            animes: response.data.data, 
            query: query 
        });
    } catch (error) {
        res.status(500).send("Error searching for anime.");
    }
});

// GET ALL DISCUSSIONS
app.get('/discussion', (req, res) => {
    const threads = db.prepare('SELECT * FROM threads ORDER BY created_at DESC').all();
    res.render('discussion', { threads: threads });
});

// POST A NEW THREAD
app.post('/discussion/new', (req, res) => {
    const { title, content } = req.body;
    const insert = db.prepare('INSERT INTO threads (title, content) VALUES (?, ?)');
    insert.run(title, content);
    res.redirect('/discussion');
});