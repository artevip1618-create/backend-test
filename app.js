const express = require('express');
const cors = require('cors');
const dns = require('node:dns');
const jwt = require('jsonwebtoken');

dns.setDefaultResultOrder('verbatim');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// CONFIGURAÇÃO: URL base dos microsserviços (SEM /api/login no final)
const SERVICO_LOGIN_BASE = process.env.URL_LOGIN || 'http://localhost:3002';

const SERVICO_FILMES_BASE = process.env.URL_FILMES || 'http://localhost:3003';
const INTERNAL_KEY = process.env.INTERNAL_KEY || '';
const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-troque-em-producao';

// Autenticação: exige "Authorization: Bearer <token>" emitido no login
function autenticar(req, res, next) {
    const [tipo, token] = (req.get('authorization') || '').split(' ');
    if (tipo !== 'Bearer' || !token) {
        return res.status(401).json({ erro: 'Token de autenticação ausente.' });
    }
    try {
        req.usuario = jwt.verify(token, JWT_SECRET);
        next();
    } catch {
        res.status(401).json({ erro: 'Token inválido ou expirado.' });
    }
}

// ==========================================
// ROTAS DE LOGIN E USUÁRIOS (Repassadas ao back-login)
// ==========================================

// 1. Login
app.post('/api/login', async (req, res) => {
    try {
        const resposta = await fetch(`${SERVICO_LOGIN_BASE}/api/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(req.body)
        });

        const dados = await resposta.json();
        if (resposta.ok && dados.usuario) {
            dados.token = jwt.sign(
                { id: dados.usuario.id, email: dados.usuario.email },
                JWT_SECRET,
                { expiresIn: '8h' }
            );
        }
        res.status(resposta.status).json(dados);
    } catch (error) {
        console.error('Erro no serviço de login:', error);
        res.status(502).json({ erro: 'Serviço de Login indisponível' });
    }
});

// 2. Recuperar senha
app.post('/api/login/recuperar-senha', async (req, res) => {
    try {
        const resposta = await fetch(`${SERVICO_LOGIN_BASE}/api/login/recuperar-senha`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(req.body)
        });

        const dados = await resposta.json();
        res.status(resposta.status).json(dados);
    } catch (error) {
        console.error('Erro ao recuperar senha:', error);
        res.status(502).json({ erro: 'Serviço de Login indisponível' });
    }
});

// 3. Cadastrar usuário
app.post('/api/usuarios', async (req, res) => {
    try {
        const resposta = await fetch(`${SERVICO_LOGIN_BASE}/api/usuarios`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(req.body)
        });

        const dados = await resposta.json();
        res.status(resposta.status).json(dados);
    } catch (error) {
        console.error('Erro ao cadastrar usuário:', error);
        res.status(502).json({ erro: 'Serviço de Usuários indisponível' });
    }
});

// 4. Deletar usuário
app.delete('/api/usuarios/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const resposta = await fetch(`${SERVICO_LOGIN_BASE}/api/usuarios/${id}`, {
            method: 'DELETE'
        });

        const dados = await resposta.json();
        res.status(resposta.status).json(dados);
    } catch (error) {
        console.error('Erro ao deletar usuário:', error);
        res.status(502).json({ erro: 'Serviço de Usuários indisponível' });
    }
});

// ==========================================
// ROTAS DE FILMES (Repassadas ao microsserviço de filmes)
// ==========================================
async function repassarFilmes(req, res, caminho, erroMsg) {
    try {
        const opcoes = {
            method: req.method,
            headers: { 'Content-Type': 'application/json', 'x-internal-key': INTERNAL_KEY }
        };
        if (req.method === 'POST' || req.method === 'PUT') opcoes.body = JSON.stringify(req.body ?? {});
        const resposta = await fetch(`${SERVICO_FILMES_BASE}${caminho}`, opcoes);
        const dados = await resposta.json();
        res.status(resposta.status).json(dados);
    } catch (error) {
        console.error(erroMsg, error);
        res.status(502).json({ erro: 'Serviço de Filmes indisponível' });
    }
}

app.post('/api/v1/filmes', autenticar, (req, res) => repassarFilmes(req, res, '/api/v1/filmes', 'Erro ao cadastrar filme:'));
app.get('/api/v1/filmes', (req, res) => repassarFilmes(req, res, '/api/v1/filmes', 'Erro ao listar filmes:'));
app.get('/api/v1/filmes/:id', (req, res) => repassarFilmes(req, res, `/api/v1/filmes/${encodeURIComponent(req.params.id)}`, 'Erro ao buscar filme:'));
app.put('/api/v1/filmes/:id', autenticar, (req, res) => repassarFilmes(req, res, `/api/v1/filmes/${encodeURIComponent(req.params.id)}`, 'Erro ao atualizar filme:'));
app.delete('/api/v1/filmes/:id', autenticar, (req, res) => repassarFilmes(req, res, `/api/v1/filmes/${encodeURIComponent(req.params.id)}`, 'Erro ao remover filme:'));

// Inicialização do Servidor
app.listen(PORT, '0.0.0.0', () => {
    console.log(`API Gateway rodando na porta ${PORT}`);
    console.log(`Apontando para o serviço de usuários em: ${SERVICO_LOGIN_BASE}`);
});
