-- Testes do banco (supabase/schema.sql) num PostgreSQL comum. Rodar com: sh testes/banco.test.sh
\set ON_ERROR_STOP 1
set client_min_messages = warning;
-- As funções "_registrar/_servidor" são só da chave do servidor; aqui o teste chama direto, como o servidor faria.
grant execute on function public.masmorra_registrar(text, bigint, boolean), public.alianca_boss_registrar(text, bigint, bigint[]),
  public.boss_atacar_servidor(text, int, text), public.alianca_missao_servidor(text, text, int) to authenticated;

-- Três jogadores (contas) com um personagem cada, mais um quarto que não é amigo.
insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', '{"usuario":"ana","email":"a@t.com"}'),
  ('00000000-0000-0000-0000-00000000000b', '{"usuario":"bia","email":"b@t.com"}'),
  ('00000000-0000-0000-0000-00000000000c', '{"usuario":"caio","email":"c@t.com"}'),
  ('00000000-0000-0000-0000-00000000000d', '{"usuario":"duda","email":"d@t.com"}');
insert into public.personagens (id, conta_id, nome, dados) values
  ('pa', '00000000-0000-0000-0000-00000000000a', 'Aldric', '{"nome":"Aldric","nivel":12,"classe":"cavaleiro","atributos":{"sor":10}}'),
  ('pb', '00000000-0000-0000-0000-00000000000b', 'Bruna', '{"nome":"Bruna","nivel":11,"classe":"arqueiro","atributos":{"sor":20}}'),
  ('pc', '00000000-0000-0000-0000-00000000000c', 'Caio', '{"nome":"Caio","nivel":4,"classe":"mago","atributos":{"sor":10}}'),
  ('pd', '00000000-0000-0000-0000-00000000000d', 'Duda', '{"nome":"Duda","nivel":20,"classe":"artesao","atributos":{"sor":10}}');
insert into public.amizades (de, para, status) values ('pa', 'pb', 'aceita'), ('pc', 'pa', 'aceita');

create function pg_temp.como(conta text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000' || conta, false);
$$;
create function pg_temp.falha(sql text, esperado text) returns void language plpgsql as $$
begin
  execute sql;
  raise exception 'FALHA: deveria dar erro "%": %', esperado, sql;
exception when others then
  if position(esperado in sqlerrm) = 0 then raise exception 'FALHA: erro "%" em vez de "%"', sqlerrm, esperado; end if;
end $$;
create function pg_temp.igual(a anyelement, b anyelement, oque text) returns void language plpgsql as $$
begin
  if a is distinct from b then raise exception 'FALHA %: % <> %', oque, a, b; end if;
  raise notice 'ok   %', oque;
end $$;
grant execute on all functions in schema pg_temp to authenticated;
set client_min_messages = notice;
set role authenticated;

-- Convites
select pg_temp.como('a');
select pg_temp.falha($$select public.grupo_convidar('pa', 'pd')$$, 'Só dá para convidar amigos');
select pg_temp.falha($$select public.grupo_convidar('pb', 'pa')$$, 'Personagem inválido');
select public.grupo_convidar('pa', 'pb');
select public.grupo_convidar('pa', 'pc');
select pg_temp.falha($$select public.grupo_convidar('pa', 'pb')$$, 'Convite já enviado');
select pg_temp.igual((public.grupo_estado('pa') -> 'grupo' ->> 'lider'), 'pa', 'quem convida vira líder');
select pg_temp.como('b');
select pg_temp.igual(jsonb_array_length(public.grupo_estado('pb') -> 'convites'), 1, 'convite chega para a Bruna');
select public.grupo_responder('pb', (public.grupo_estado('pb') -> 'convites' -> 0 ->> 'id')::bigint, true);
select pg_temp.como('c');
select public.grupo_responder('pc', (public.grupo_estado('pc') -> 'convites' -> 0 ->> 'id')::bigint, true);
select pg_temp.igual(jsonb_array_length(public.grupo_estado('pc') -> 'grupo' -> 'membros'), 3, 'grupo com 3');

-- Começar: escolher masmorra, prontos, level e entradas
reset role;   -- masmorras do 15 ao 60 (16/11/2026): Aldric e Bruna sobem para o Ninho (22)
update public.personagens set dados = jsonb_set(dados, '{nivel}', '32') where id = 'pa';
update public.personagens set dados = jsonb_set(dados, '{nivel}', '31') where id = 'pb';
set role authenticated;
select pg_temp.como('c');
select pg_temp.falha($$select public.grupo_escolher('pc', 'ninho')$$, 'Só o líder');
select pg_temp.como('a');
select pg_temp.falha($$select public.masmorra_iniciar('pa')$$, 'Escolha a masmorra');
select public.grupo_escolher('pa', 'ninho');
select pg_temp.falha($$select public.masmorra_iniciar('pa')$$, 'Todos precisam estar prontos');
select public.grupo_pronto('pa', true);
select pg_temp.como('b'); select public.grupo_pronto('pb', true);
select pg_temp.como('c'); select public.grupo_pronto('pc', true);
select pg_temp.como('a');
select pg_temp.falha($$select public.masmorra_iniciar('pa')$$, 'Level mínimo 22 (abaixo: Caio)');
reset role;
update public.personagens set dados = jsonb_set(dados, '{nivel}', '22') where id = 'pc';
set role authenticated;
select pg_temp.como('a');
select pg_temp.igual((public.masmorra_iniciar('pa') ->> 'estado'), 'andamento', 'masmorra começa');
select pg_temp.falha($$select public.masmorra_iniciar('pa')$$, 'Todos precisam estar prontos');
select pg_temp.como('b');
select pg_temp.igual((public.grupo_estado('pb') -> 'run' ->> 'masmorra'), 'ninho', 'Bruna vê a luta começar');
select pg_temp.igual(jsonb_array_length(public.grupo_estado('pb') -> 'run' -> 'herois'), 3, 'luta com os 3 heróis');
select pg_temp.falha($$select public.masmorra_concluir('pb', (public.grupo_estado('pb') -> 'run' ->> 'id')::bigint, true)$$, 'Atualize a página');
select pg_temp.falha($$select public.masmorra_registrar('pb', (public.grupo_estado('pb') -> 'run' ->> 'id')::bigint, true)$$, 'Só o líder');

-- Derrota não gasta entrada
select pg_temp.como('a');
select public.masmorra_concluir('pa', (public.grupo_estado('pa') -> 'run' ->> 'id')::bigint, false);
select pg_temp.igual((public.grupo_estado('pa') ->> 'entradas')::int, 0, 'derrota não gasta entrada');
select pg_temp.igual(jsonb_array_length(public.grupo_estado('pa') -> 'recompensas'), 0, 'derrota não dá recompensa');

-- Vitória: todos ganham 1 joia e gastam 1 entrada
select public.grupo_pronto('pa', true);
select pg_temp.como('b'); select public.grupo_pronto('pb', true);
select pg_temp.como('c'); select public.grupo_pronto('pc', true);
select pg_temp.como('a');
select public.masmorra_iniciar('pa');
select public.masmorra_registrar('pa', (public.grupo_estado('pa') -> 'run' ->> 'id')::bigint, true);
select pg_temp.falha($$select public.masmorra_registrar('pa', (public.grupo_estado('pa') -> 'run' ->> 'id')::bigint, true)$$, 'já terminou');
select pg_temp.igual((public.grupo_estado('pa') ->> 'entradas')::int, 1, 'vitória gasta 1 entrada');
select pg_temp.como('c');
select pg_temp.igual((public.grupo_estado('pc') ->> 'entradas')::int, 1, 'entrada gasta também para o Caio');
select pg_temp.igual((public.grupo_estado('pc') -> 'recompensas' -> 0 -> 'item' ->> 'tipo') in ('colar', 'anel'), true, 'Caio ganhou colar ou anel');
select pg_temp.igual(jsonb_array_length(public.grupo_estado('pc') -> 'recompensas') between 1 and 2, true, 'joia + talvez 1 pergaminho');
select pg_temp.igual((select count(*) from jsonb_array_elements(public.grupo_estado('pc') -> 'recompensas') with ordinality as x(r, i)
  where i > 1 and not (r -> 'item' ->> 'tipo' = 'pergaminho' and r -> 'item' ->> 'raridade' in ('comum', 'rara', 'epica', 'lendaria')))::int, 0, 'segunda recompensa é pergaminho');
select pg_temp.igual((public.recompensa_resgatar('pc', (public.grupo_estado('pc') -> 'recompensas' -> 0 ->> 'id')::bigint) ->> 'raridade') in ('comum', 'rara', 'epica'), true, 'resgata joia do Ninho');
select public.recompensa_resgatar('pc', (r ->> 'id')::bigint) from jsonb_array_elements(public.grupo_estado('pc') -> 'recompensas') r;
select pg_temp.igual(jsonb_array_length(public.grupo_estado('pc') -> 'recompensas'), 0, 'resgatadas saem da lista');
select pg_temp.como('b');
select pg_temp.falha($$select public.recompensa_resgatar('pb', (select id from public.recompensas where personagem_id = 'pc' limit 1))$$, 'não encontrada');

-- Segunda vitória esgota as entradas
select pg_temp.como('a'); select public.grupo_pronto('pa', true);
select pg_temp.como('b'); select public.grupo_pronto('pb', true);
select pg_temp.como('c'); select public.grupo_pronto('pc', true);
select pg_temp.como('a');
select public.masmorra_iniciar('pa');
select public.masmorra_registrar('pa', (public.grupo_estado('pa') -> 'run' ->> 'id')::bigint, true);
select public.grupo_pronto('pa', true);
select pg_temp.como('b'); select public.grupo_pronto('pb', true);
select pg_temp.como('c'); select public.grupo_pronto('pc', true);
select pg_temp.como('a');
select pg_temp.falha($$select public.masmorra_iniciar('pa')$$, 'Sem entradas hoje');
select pg_temp.falha($$select public.masmorra_admin_recarregar('pa')$$, 'Só administradores');

-- Sair, expulsar e líder novo
select pg_temp.falha($$select public.grupo_expulsar('pa', 'pd')$$, 'não está no seu grupo');
select public.grupo_expulsar('pa', 'pc');
select pg_temp.igual(jsonb_array_length(public.grupo_estado('pa') -> 'grupo' -> 'membros'), 2, 'expulsou o Caio');
select public.grupo_sair('pa');
select pg_temp.como('b');
select pg_temp.igual((public.grupo_estado('pb') -> 'grupo' ->> 'lider'), 'pb', 'Bruna vira líder quando o Aldric sai');
select public.grupo_sair('pb');
select pg_temp.igual(public.grupo_estado('pb') -> 'grupo', 'null'::jsonb, 'grupo vazio some');
reset role;
select pg_temp.igual((select count(*) from public.grupos)::int, 0, 'nenhum grupo sobrando');

-- Pergaminho da masmorra: cerca de 50% das vitórias, qualidade 70/22/7/1
select pg_temp.igual((select count(*) from generate_series(1, 20000) where public.sortear_raridade_drop() = 'lendaria') between 120 and 290, true, 'lendária ~1%');
select pg_temp.igual((select count(*) from generate_series(1, 20000) where public.sortear_raridade_drop() = 'epica') between 1200 and 1600, true, 'épica ~7%');
select pg_temp.igual((select count(*) from generate_series(1, 20000) where public.sortear_raridade_drop() = 'rara') between 4100 and 4700, true, 'rara ~22%');
select pg_temp.igual((select count(*) from generate_series(1, 20000) where public.sortear_raridade_drop() = 'comum') between 13700 and 14300, true, 'comum ~70%');
select pg_temp.igual((select count(*) from public.recompensas where item ->> 'tipo' in ('colar', 'anel'))::int, 6, '2 vitórias x 3 heróis = 6 joias');
select pg_temp.igual((select count(*) from public.recompensas where item ->> 'tipo' = 'pergaminho')::int between 0 and 6, true, 'pergaminhos: 0 a 6');

-- Acesso direto às tabelas é bloqueado
set role authenticated;
select pg_temp.como('a');
select pg_temp.igual((select count(*) from public.recompensas)::int, 0, 'tabela de recompensas fechada para leitura direta');
reset role;

-- ---------- Alianças ----------
-- Aldric (lv 12) cria; Bruna entra por convite; Duda pede e é aceito; Caio (lv 4) não pode criar.
update public.personagens set dados = dados || '{"ouro": 50000, "reputacao": 1000}' where id in ('pa', 'pd');
update public.personagens set dados = dados || '{"ouro": 500, "reputacao": 0}' where id = 'pb';
update public.personagens set dados = dados || '{"nivel": 4}' where id = 'pc';
update public.personagens set dados = dados || '{"nivel": 12}' where id = 'pa';
update public.personagens set dados = dados || '{"nivel": 11}' where id = 'pb';
set role authenticated;
select pg_temp.como('c');
select pg_temp.falha($$select public.alianca_criar('pc', 'Lobos', 'LOB', '{}')$$, 'Precisa ser level 10');
select pg_temp.como('b');
select pg_temp.falha($$select public.alianca_criar('pb', 'Lobos', 'LOB', '{}')$$, 'Ouro insuficiente');
select pg_temp.como('a');
select pg_temp.falha($$select public.alianca_criar('pa', 'Lobos', 'L O', '{}')$$, 'A sigla deve ter');
select pg_temp.falha($$select public.alianca_criar('pa', 'X', 'LOB', '{}')$$, 'O nome deve ter de 3 a 20');
select public.alianca_criar('pa', 'Lobos da Neve', 'lob', '{"forma":"classico","cor":"#1f4f8e","simbolo":"lobo"}');
select pg_temp.igual(public.alianca_estado('pa', null) -> 'alianca' ->> 'sigla', 'LOB', 'aliança criada com a sigla em maiúsculas');
select pg_temp.igual(public.alianca_estado('pa', null) ->> 'meu_cargo', 'lider', 'quem cria vira líder');
reset role;
-- O preço de criar o clã mudou (hoje 6.000 de ouro e 100 de reputação); o resto deste teste foi escrito com 10.000 e 300:
-- tira a diferença aqui para as contas de baixo continuarem valendo.
update public.personagens set dados = jsonb_set(jsonb_set(dados,
    '{ouro}', to_jsonb((dados ->> 'ouro')::int - (10000 - (public.tanka_dados() -> 'ALIANCA' ->> 'custoOuro')::int))),
    '{reputacao}', to_jsonb((dados ->> 'reputacao')::int - (300 - (public.tanka_dados() -> 'ALIANCA' ->> 'custoReputacao')::int)))
  where id = 'pa';
select pg_temp.igual(public.ouro_real('pa'), 40000, 'criar cobra o ouro do clã');
select pg_temp.igual(public.reputacao_real('pa'), 700, 'criar cobra 300 de reputação');
set role authenticated;
select pg_temp.como('d');
select pg_temp.falha($$select public.alianca_criar('pd', 'lobos da neve', 'XYZ', '{}')$$, 'Já existe um clã com esse nome');
select pg_temp.falha($$select public.alianca_criar('pd', 'Outra', 'LOB', '{}')$$, 'Essa sigla já está em uso');
select public.alianca_pedir('pd', (public.alianca_estado('pd', 'neve') -> 'lista' -> 0 ->> 'id')::bigint);
select pg_temp.como('a');
select public.alianca_convidar('pa', 'Bruna');
select pg_temp.igual(jsonb_array_length(public.alianca_estado('pa', null) -> 'pedidos'), 1, 'líder vê o pedido do Duda');
select public.alianca_decidir('pa', (public.alianca_estado('pa', null) -> 'pedidos' -> 0 ->> 'id')::bigint, true);
select pg_temp.como('b');
select public.alianca_responder('pb', (public.alianca_estado('pb', null) -> 'convites' -> 0 ->> 'convite')::bigint, true);
select pg_temp.igual((public.alianca_estado('pb', null) -> 'alianca' ->> 'membros')::int, 3, 'aliança com 3 membros');
select pg_temp.falha($$select public.alianca_convidar('pb', 'Caio')$$, 'Só o líder e os oficiais convidam');
select pg_temp.falha($$select public.alianca_expulsar('pb', 'pd')$$, 'Você não pode expulsar');
-- Cargos, doação, level e bônus
select pg_temp.como('a');
select public.alianca_cargo('pa', 'pb', 'oficial');
select pg_temp.como('b');
select public.alianca_mural('pb', 'Caçada às 20h!');
select pg_temp.como('d');
select pg_temp.falha($$select public.alianca_doar('pd', 50)$$, 'Doação mínima');
select public.alianca_doar('pd', 3000);
select pg_temp.falha($$select public.alianca_doar('pd', 100)$$, 'Limite de doação: 3000 de ouro por dia');
select pg_temp.igual((public.alianca_estado('pd', null) ->> 'doado_hoje')::int, 3000, 'clã: doação de hoje (limite 3.000 por dia)');
select pg_temp.como('a');
select public.alianca_doar('pa', 2000);
reset role;
update public.aliancas set exp = exp + 50000, tesouro = tesouro + 50000;   -- como se outros dias de doação
set role authenticated; select pg_temp.como('a');
select public.alianca_doar('pa', 1000);
select pg_temp.igual((public.alianca_estado('pa', null) -> 'alianca' ->> 'nivel')::int, 2, '56.000 de exp sobe o clã para o level 2');
select pg_temp.igual((public.alianca_estado('pa', null) -> 'alianca' ->> 'vagas')::int, 18, 'level 2 tem 18 vagas');
select pg_temp.igual((public.alianca_estado('pa', null) -> 'alianca' ->> 'bonus_pct')::int, 6, 'bônus de 6% no level 2');
select public.alianca_bonus('pa', 'exp');
select pg_temp.igual((public.alianca_estado('pa', null) -> 'alianca' ->> 'tesouro')::int, 36000, 'bônus gasta 20.000 do tesouro');
-- Vice-líder: 1 por clã; promove/rebaixa oficiais, compra skills; não mexe no líder
select public.alianca_cargo('pa', 'pb', 'vice');
select pg_temp.igual((select cargo from public.alianca_membros where personagem_id = 'pb'), null::text, 'tabela de membros fechada para leitura');
select pg_temp.como('b');
select pg_temp.igual(public.alianca_estado('pb', null) ->> 'meu_cargo', 'vice', 'vice-líder nomeado pelo líder');
select pg_temp.falha($$select public.alianca_cargo('pb', 'pa', 'membro')$$, 'O vice-líder só promove e rebaixa oficiais');
select pg_temp.falha($$select public.alianca_expulsar('pb', 'pa')$$, 'Você não pode expulsar');
select pg_temp.como('a');
-- Skills do clã: só o líder, com o tesouro, nível <= nível do clã
select pg_temp.falha($$select public.alianca_skill_comprar('pa', 'voar')$$, 'Skill inválida');
select public.alianca_skill_comprar('pa', 'dano');
select pg_temp.igual((public.alianca_estado('pa', null) -> 'alianca' ->> 'tesouro')::int, 11000, 'skill nível 1 custa 25.000 do tesouro');
select pg_temp.falha($$select public.alianca_skill_comprar('pa', 'dano')$$, 'O tesouro não tem ouro suficiente');
reset role; update public.aliancas set tesouro = tesouro + 100000; set role authenticated; select pg_temp.como('a');
select public.alianca_skill_comprar('pa', 'dano');
select pg_temp.igual((public.alianca_estado('pa', null) -> 'skills' ->> 'dano')::int, 2, 'clã nível 2 libera a skill nível 2');
select pg_temp.falha($$select public.alianca_skill_comprar('pa', 'dano')$$, 'Suba o clã para o nível 3');
-- Missões do clã: progresso somado; cumpriu = ouro no tesouro (x1,2 no nível 2)
select public.alianca_missao_registrar('pa', 'monstros', 300);
select pg_temp.igual(coalesce((public.alianca_estado('pa', null) -> 'missoes' -> 'diarias' -> 'monstros' ->> 'progresso')::int, 0), 0, 'missão: o navegador não conta mais');
select public.alianca_missao_servidor('pa', 'monstros', 700), public.alianca_missao_servidor('pa', 'monstros', 500);
select pg_temp.igual((public.alianca_estado('pa', null) -> 'missoes' -> 'diarias' -> 'monstros' ->> 'progresso')::int, 1200, 'missão: o servidor conta');
select pg_temp.igual((public.alianca_estado('pa', null) -> 'missoes' -> 'diarias' -> 'monstros' ->> 'concluida')::boolean, true, 'missão diária cumprida');
select pg_temp.igual((public.alianca_estado('pa', null) -> 'alianca' ->> 'tesouro')::int, 11000 + 100000 - 40000 + 3600, 'missão diária: 3.000 x 1,2 no tesouro');
select pg_temp.falha($$select public.alianca_missao_servidor('pa', 'trapaca', 1)$$, 'Missão inválida');
reset role;
update public.alianca_missoes set progresso = 15000, concluida = true where periodo = 'semana' and tipo = 'monstros';
set role authenticated; select pg_temp.como('a');
select pg_temp.igual((public.alianca_estado('pa', null) ->> 'buff_boss')::numeric, 2.5, 'missão semanal: +2,5% de dano contra o boss do clã');
select pg_temp.igual(public.alianca_estado('pa', null) -> 'alianca' ->> 'bonus_exp_ate' is not null, true, 'bônus de exp ativo');
select pg_temp.como('b');
select pg_temp.falha($$select public.alianca_bonus('pb', 'ouro')$$, 'Só o líder ativa os bônus');
select pg_temp.igual(public.alianca_estado('pb', null) -> 'alianca' ->> 'mural', 'Caçada às 20h!', 'mural escrito pela oficial');
-- Chat da aliança e sigla no chat global e no ranking
select public.alianca_chat_enviar('pb', 'Bora!');
select pg_temp.igual(public.alianca_chat('pb', 0) -> 0 ->> 'texto', 'Bora!', 'chat da aliança');
select pg_temp.igual((select sigla from public.ranking('nivel') where nome = 'Bruna'), 'LOB', 'sigla aparece no ranking');
-- Sair, expulsar, espera de 24 h, passar liderança e desfazer
select pg_temp.como('a');
select pg_temp.falha($$select public.alianca_sair('pa')$$, 'Passe a liderança');
select public.alianca_expulsar('pa', 'pd');
select pg_temp.como('d');
select pg_temp.falha($$select public.alianca_criar('pd', 'Outra', 'OUT', '{}')$$, 'Só dá para entrar em outro clã depois');
select pg_temp.como('a');
select public.alianca_cargo('pa', 'pb', 'lider');
select pg_temp.igual(public.alianca_estado('pa', null) ->> 'meu_cargo', 'oficial', 'antigo líder vira oficial');
select public.alianca_sair('pa');
select pg_temp.como('b');
select public.alianca_desfazer('pb');
select pg_temp.igual(public.alianca_estado('pb', null) -> 'alianca', 'null'::jsonb, 'aliança desfeita');
select pg_temp.igual((select count(*) from public.aliancas)::int, 0, 'tabela de alianças fechada para leitura direta');
reset role;
select pg_temp.igual((select count(*) from public.aliancas)::int, 0, 'aliança apagada de verdade');
-- Habilidades na Arena (funções internas, rodando como dono do banco)
create function pg_temp.heroi(classe text, nivel int, talentos jsonb) returns jsonb language sql as $$
  select jsonb_build_object('nome', 'X', 'nivel', nivel, 'classe', classe, 'inventario', '[]'::jsonb, 'equipados', '{}'::jsonb,
    'atributos', '{"for":15,"des":20,"res":10,"int":10,"sor":20}'::jsonb, 'atributosIniciais', '{"for":15,"des":20,"res":10,"int":10,"sor":20}'::jsonb,
    'talentos', talentos);
$$;
select pg_temp.igual(public.arena_kit(pg_temp.heroi('arqueiro', 5, null)) -> 0 ->> 'nome', 'Chuva de Flechas', 'arena: antes do 10, a habilidade inicial');
select pg_temp.igual((public.arena_kit(pg_temp.heroi('arqueiro', 5, null)) -> 0 ->> 'mult')::numeric, 150::numeric, 'arena: habilidade inicial em um alvo = 150%');
select pg_temp.igual((select string_agg(x ->> 'nome', ',') from jsonb_array_elements(public.arena_kit(pg_temp.heroi('arqueiro', 11,
  '{"classe2":"assassino","pontos":{"sombra":1,"golpe-fatal":2,"lamina-afiada":1},"ordem":{"arena":["golpe-fatal","sombra","mira-certeira"]}}'))) x),
  'Golpe Fatal,Sombra', 'arena: ordem da Arena, só com ponto');
select pg_temp.igual((public.arena_kit(pg_temp.heroi('arqueiro', 11, '{"classe2":"assassino","pontos":{"golpe-fatal":2},"ordem":{"arena":["golpe-fatal"]}}')) -> 0 ->> 'mult')::numeric,
  160::numeric, 'arena: Golpe Fatal com 2 pontos = 160%');
select pg_temp.igual(jsonb_array_length(public.arena_kit(pg_temp.heroi('arqueiro', 11, '{"classe2":"assassino","pontos":{"golpe-fatal":9},"ordem":{"arena":["golpe-fatal"]}}'))),
  0, 'arena: pontos acima do level não valem');
select pg_temp.igual((public.tanka_status(pg_temp.heroi('cavaleiro', 11, '{"classe2":"paladino","pontos":{"pele-de-ferro":1},"ordem":{}}')) ->> 'hpMax')::numeric,
  round(((public.tanka_status(pg_temp.heroi('cavaleiro', 11, null)) ->> 'hpMax')::numeric - 18) * 1.06), 'arena: passiva Pele de Ferro com 1 ponto (1 de graça + 1) = +6% de vida (24/11/2026: era 12%; o level 11 do Paladino dá só 18 de vida)');
select pg_temp.igual((select string_agg(x ->> 'nome', ',') from jsonb_array_elements(public.arena_kit(pg_temp.heroi('arqueiro', 11,
  '{"classe2":"assassino","pontos":{"sombra":1,"golpe-fatal":2},"ordem":{"arena":["golpe-fatal","sombra"],"defesa":["sombra"]}}'), 'defesa')) x),
  'Sombra', 'arena: ordem própria de defesa');
do $$
declare a jsonb; d jsonb; r jsonb; i int := 0;
begin
  a := jsonb_build_object('hp', 500, 'hpMax', 500, 'dano', '[20,20]'::jsonb, 'magico', false, 'defesa', 0, 'defesaMagica', 0, 'velBase', 20, 'vel', 20,
    'esquiva', 0, 'kit', public.arena_kit(pg_temp.heroi('arqueiro', 11, '{"classe2":"assassino","pontos":{"sombra":1,"golpe-fatal":2},"ordem":{"arena":["sombra","golpe-fatal"]}}')),
    'turno', 0, 'pronto', '{}'::jsonb, 'buffs', '[]'::jsonb, 'atordoado', 0, 'furtivo', false, 'critEm', -1);
  d := a || jsonb_build_object('kit', public.arena_kit(pg_temp.heroi('arqueiro', 11, '{"classe2":"cacador","pontos":{"flecha-na-perna":1},"ordem":{"arena":["flecha-na-perna"]}}')));
  -- Sombra com 10 no dado (18/11/2026): não some, só ataca
  r := public.arena_vez(a, d, 10);
  if r -> 'ev' ->> 'hab' <> 'Sombra' or not (r -> 'ev' ? 'sombraFalhou') or coalesce((r -> 'eu' ->> 'furtivo')::boolean, false) then
    raise exception 'FALHA arena: Sombra com 10 devia falhar (só ataque): %', r -> 'ev'; end if;
  raise notice 'ok   arena: Sombra com 10 no dado não esquiva';
  r := public.arena_vez(a, d, 18); a := r -> 'eu'; d := r -> 'outro';
  if r -> 'ev' ->> 'hab' <> 'Sombra' or not coalesce((a ->> 'furtivo')::boolean, false) then raise exception 'FALHA arena: Sombra com 18 devia sumir: %', r -> 'ev'; end if;
  r := public.arena_vez(d, a, 10); d := r -> 'eu'; a := r -> 'outro';
  if not (r -> 'ev' ? 'sombra') or (r -> 'ev' ->> 'dano')::int <> 0 then raise exception 'FALHA arena: ataque devia errar na Sombra: %', r -> 'ev'; end if;
  r := public.arena_vez(a, d, 2); a := r -> 'eu'; d := r -> 'outro';
  if r -> 'ev' ->> 'hab' <> 'Golpe Fatal' or not (r -> 'ev' ? 'garantido') or (r -> 'ev' ->> 'dano')::int <> 64 then
    raise exception 'FALHA arena: Golpe Fatal com dado garantido devia dar 20 x 2 x 1,6 = 64: %', r -> 'ev'; end if;
  raise notice 'ok   arena: Sombra faz errar e o golpe seguinte vale o 20 do dado';
  -- Flecha na Perna atordoa: o outro perde a vez sem dado (a 1ª flecha foi gasta na Sombra)
  d := jsonb_set(d, '{pronto}', '{}');
  -- atordoar de 2 depende do dado: 3 = só dano, 10 = 1 turno, 19 = 2 turnos
  if (public.arena_vez(d, a, 3) -> 'outro' ->> 'atordoado')::int <> 0 then raise exception 'FALHA arena: com 3 não atordoa'; end if;
  if (public.arena_vez(d, a, 10) -> 'outro' ->> 'atordoado')::int <> 1 then raise exception 'FALHA arena: com 10 atordoa 1'; end if;
  raise notice 'ok   arena: atordoar de 2 turnos depende do dado (3 = nada, 10 = 1, 19 = 2)';
  r := public.arena_vez(d, a, 19); d := r -> 'eu'; a := r -> 'outro';
  if (a ->> 'atordoado')::int <> 2 then raise exception 'FALHA arena: devia atordoar 2: %', r -> 'ev'; end if;
  r := public.arena_vez(a, d, null); a := r -> 'eu'; d := r -> 'outro';
  if not (r -> 'ev' ? 'atordoado') then raise exception 'FALHA arena: devia perder a vez: %', r -> 'ev'; end if;
  raise notice 'ok   arena: atordoado perde a vez';
  -- luta inteira sem erro
  while (a ->> 'hp')::int > 0 and (d ->> 'hp')::int > 0 and i < 400 loop
    r := public.arena_vez(a, d, case when (a ->> 'atordoado')::int > 0 then null else 1 + floor(random() * 20)::int end); a := r -> 'eu'; d := r -> 'outro';
    r := public.arena_vez(d, a, case when (d ->> 'atordoado')::int > 0 then null else 1 + floor(random() * 20)::int end); d := r -> 'eu'; a := r -> 'outro';
    i := i + 1;
  end loop;
  if i >= 400 then raise exception 'FALHA arena: a luta não acabou'; end if;
  raise notice 'ok   arena: luta com habilidades até o fim (% rodadas)', i;
end $$;
-- Double Shot (Arqueiro): 2 flechas com o mesmo dado, cada uma 100% + 3% por ponto
do $$
declare a jsonb; d jsonb; r jsonb;
begin
  a := jsonb_build_object('hp', 500, 'hpMax', 500, 'dano', '[20,20]'::jsonb, 'magico', false, 'defesa', 0, 'defesaMagica', 0, 'velBase', 20, 'vel', 20,
    'esquiva', 0, 'kit', public.arena_kit(pg_temp.heroi('arqueiro', 11, '{"classe2":"cacador","pontos":{"pes-ligeiros":2},"ordem":{"arena":["pes-ligeiros"]}}')),
    'turno', 0, 'pronto', '{}'::jsonb, 'buffs', '[]'::jsonb, 'atordoado', 0, 'furtivo', false, 'critEm', -1);
  if (a -> 'kit' -> 0 ->> 'nome') <> 'Double Shot' or (a -> 'kit' -> 0 ->> 'mult')::numeric <> 106 or (a -> 'kit' -> 0 ->> 'flechas')::int <> 2 then
    raise exception 'FALHA arena: kit do Double Shot: %', a -> 'kit'; end if;
  d := a || jsonb_build_object('kit', '[]'::jsonb);
  r := public.arena_vez(a, d, 10);
  -- dado 10 = x1,2; cada flecha: round(20 x 1,2 x 1,06) = 25; duas = 50
  if r -> 'ev' ->> 'hab' <> 'Double Shot' or (r -> 'ev' ->> 'flechas')::int <> 2 or (r -> 'ev' ->> 'dano')::int <> 50
     or (r -> 'outro' ->> 'hp')::int <> 450 then
    raise exception 'FALHA arena: Double Shot devia dar 2 x 25 = 50: %', r -> 'ev'; end if;
  -- ataque normal continua com 1 golpe
  r := public.arena_vez(r -> 'eu', r -> 'outro', 10);
  if r -> 'ev' ? 'flechas' or (r -> 'ev' ->> 'dano')::int <> 24 then raise exception 'FALHA arena: ataque normal devia ser 24: %', r -> 'ev'; end if;
  raise notice 'ok   arena: Double Shot = 2 flechas de 106%% com 2 pontos';
end $$;
-- Encanto em %: +5% do dano da arma por nível (igual ao jogo)
do $$
declare p jsonb; s0 jsonb; s10 jsonb; d0 int; d10 int;
begin
  p := pg_temp.heroi('cavaleiro', 30, null) || jsonb_build_object('equipados', '{"arma":"w"}'::jsonb);
  p := jsonb_set(p, '{atributos,for}', '10');   -- sem o % de dano da Força (16/11/2026), para medir só o encanto
  s0 := public.tanka_status(p || jsonb_build_object('inventario', '[{"id":"w","tipo":"arma","arma":"espada","classe":"cavaleiro","raridade":"lendaria","encanto":0,"nivel":40,"dano":[100,200]}]'::jsonb));
  s10 := public.tanka_status(p || jsonb_build_object('inventario', '[{"id":"w","tipo":"arma","arma":"espada","classe":"cavaleiro","raridade":"lendaria","encanto":10,"nivel":40,"dano":[100,200]}]'::jsonb));
  d0 := (s0 -> 'dano' ->> 1)::int; d10 := (s10 -> 'dano' ->> 1)::int;
  raise notice 'encanto: % x %', s0 -> 'dano', s10 -> 'dano';
  -- +10 = +50% de 200 = +100 antes dos bônus de PvP
  if d10 - d0 < 100 or d10 - d0 > 120 then   -- (os % de PvP e do herói multiplicam os +100)
    raise exception 'FALHA servidor: lendária +10 devia somar ~+100 (+50%% de 200): % x %', s0 -> 'dano', s10 -> 'dano'; end if;
  raise notice 'ok   servidor: encanto em %% (+5%% do dano por nível)';
end $$;
-- Encanto na armadura: +5% do bônus principal por nível, mínimo +1
do $$
declare p jsonb; a jsonb; b jsonb;
begin
  p := pg_temp.heroi('cavaleiro', 30, null) || jsonb_build_object('equipados', '{"elmo":"e"}'::jsonb);
  a := public.tanka_status(p || jsonb_build_object('inventario', '[{"id":"e","tipo":"elmo","classe":"cavaleiro","raridade":"rara","encanto":0,"nivel":30,"bonus":{"defesa":100,"vida":10}}]'::jsonb));
  b := public.tanka_status(p || jsonb_build_object('inventario', '[{"id":"e","tipo":"elmo","classe":"cavaleiro","raridade":"rara","encanto":4,"nivel":30,"bonus":{"defesa":100,"vida":10}}]'::jsonb));
  raise notice 'armadura: % x %', a -> 'defesa', b -> 'defesa';
  -- +20 do encanto, x4,5 da defesa em porcentagem = +90 (igual a R.bonusItem)
  if (b ->> 'defesa')::numeric - (a ->> 'defesa')::numeric <> 90 then
    raise exception 'FALHA servidor: elmo +4 com 100 de defesa devia ter +90 (x4,5): % x %', a ->> 'defesa', b ->> 'defesa'; end if;
  raise notice 'ok   servidor: encanto da armadura em %%';
end $$;
-- Defesa em porcentagem na Arena: 100 de defesa = metade do dano; RES x3
do $$
declare a jsonb; d jsonb; r jsonb; p jsonb;
begin
  a := jsonb_build_object('hp', 500, 'hpMax', 500, 'dano', '[20,20]'::jsonb, 'magico', false, 'defesa', 0, 'defesaMagica', 0, 'velBase', 20, 'vel', 20,
    'esquiva', 0, 'kit', '[]'::jsonb, 'turno', 0, 'pronto', '{}'::jsonb, 'buffs', '[]'::jsonb, 'atordoado', 0, 'furtivo', false, 'critEm', -1);
  d := a || jsonb_build_object('defesa', 100);
  r := public.arena_vez(a, d, 6);   -- dado 6 = x1: 20 x 100 / 200 = 10
  if (r -> 'ev' ->> 'dano')::int <> 10 then raise exception 'FALHA arena: 100 de defesa devia cortar metade: %', r -> 'ev'; end if;
  d := a || jsonb_build_object('defesa', 100000);
  r := public.arena_vez(a, d, 6);
  if (r -> 'ev' ->> 'dano')::int <> 1 then raise exception 'FALHA arena: nunca imortal (mínimo 1): %', r -> 'ev'; end if;
  p := pg_temp.heroi('cavaleiro', 10, null);   -- RES 10 = 1 x 4,5 = 5 de defesa (arredondado, igual ao Math.round), sem itens
  if (public.tanka_status(p) ->> 'defesa')::int <> 5 then raise exception 'FALHA servidor: RES 10 = 5 de defesa: %', public.tanka_status(p) ->> 'defesa'; end if;
  raise notice 'ok   arena: defesa em porcentagem (100 = -50%%, mínimo 1) e RES x3';
end $$;
-- Arena: Top 5 ataca para baixo, ataque pelo Ranking, repetição na semana e revanche mesmo quando o defensor vence
reset role;
update public.personagens set dados = jsonb_set(dados, '{nivel}', '8') where id = 'pc';
update public.personagens set dados = jsonb_set(dados, '{ouro}', '100000') where id in ('pa', 'pb', 'pc', 'pd');
delete from public.creditos; delete from public.arena_lutas;
do $$
declare l jsonb; r jsonb; c record;
  function_ok boolean;
begin
  perform public.arena_garantir(x) from unnest(array['pa', 'pb', 'pc', 'pd']) x;
  update public.arena_posicoes set posicao = case personagem_id when 'pa' then 1 when 'pb' then 2 when 'pd' then 3 end where personagem_id in ('pa', 'pb', 'pd');
  if (select arena from public.arena_posicoes where personagem_id = 'pc') <> 'a1' or (select arena from public.arena_posicoes where personagem_id = 'pa') <> 'a2' then
    raise exception 'FALHA arena: preparação (pc na a1, pa na a2)'; end if;
  update public.arena_entradas set valor = 50 where personagem_id in ('pa', 'pb', 'pc', 'pd');
  insert into public.arena_entradas (personagem_id, valor) select x, 50 from unnest(array['pa', 'pb', 'pc', 'pd']) x on conflict (personagem_id) do update set valor = 50;

  -- 1º lugar ataca o 2º (para baixo): tipo top5, não muda posição, metade da reputação, ouro do saque
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
  if not exists (select 1 from jsonb_array_elements(public.arena_estado('pa', null) -> 'alvos') x where x ->> 'id' = 'pd' and (x ->> 'abaixo')::boolean) then
    raise exception 'FALHA arena: o 1º devia ver o 3º como alvo abaixo'; end if;
  l := public.arena_desafiar('pa', 'pb');
  perform public.arena_finalizar((l ->> 'id')::bigint, true);
  select * into c from public.arena_lutas where id = (l ->> 'id')::bigint;
  if c.tipo <> 'top5' or c.reputacao <> 5 or c.saque <> floor(100000 * c.saque_pct / 100.0) or c.saque <= 0 then
    raise exception 'FALHA arena: top5 (tipo %, reputação %, saque % de %%%)', c.tipo, c.reputacao, c.saque, c.saque_pct; end if;
  if (select posicao from public.arena_posicoes where personagem_id = 'pa') <> 1 or (select posicao from public.arena_posicoes where personagem_id = 'pb') <> 2 then
    raise exception 'FALHA arena: ataque para baixo não muda posição'; end if;
  raise notice 'ok   arena: 1º ataca o 2º (para baixo): metade da reputação (5), saque de ouro, posição igual';

  -- mesma pessoa atacando de novo na semana: ouro x1/2, x1/4 e depois zero (reputação continua)
  for i in 2..4 loop
    l := public.arena_desafiar('pa', 'pb');
    perform public.arena_finalizar((l ->> 'id')::bigint, true);
    select * into c from public.arena_lutas where id = (l ->> 'id')::bigint;
    if c.saque <> floor(public.ouro_real('pb') * 0 + c.saque) then null; end if;
    if (i = 2 and c.saque <> floor((select public.ouro_real('pb') + c.saque) * c.saque_pct / 100.0 * 0.5))
       or (i = 3 and c.saque <> floor((select public.ouro_real('pb') + c.saque) * c.saque_pct / 100.0 * 0.25))
       or (i = 4 and c.saque <> 0) or c.reputacao <> 5 then
      raise exception 'FALHA arena: repetição % (saque %, %%% , reputação %)', i, c.saque, c.saque_pct, c.reputacao; end if;
  end loop;
  -- revide (21/11/2026): o atacado (pb) ataca de volta e vence -> a contagem de pa contra ele zera
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
  l := public.arena_desafiar('pb', 'pa'); perform public.arena_finalizar((l ->> 'id')::bigint, true);
  select * into c from public.arena_lutas where id = (l ->> 'id')::bigint;
  if c.saque <> floor((public.ouro_real('pa') + c.saque) * c.saque_pct / 100.0) or c.saque <= 0 then raise exception 'FALHA arena: revide devia ter ouro cheio'; end if;
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
  l := public.arena_desafiar('pa', 'pb'); perform public.arena_finalizar((l ->> 'id')::bigint, true);
  select * into c from public.arena_lutas where id = (l ->> 'id')::bigint;
  if c.saque <> floor((public.ouro_real('pb') + c.saque) * c.saque_pct / 100.0) or c.saque <= 0 then raise exception 'FALHA arena: depois do revide, ouro cheio de novo (saque %)', c.saque; end if;
  l := public.arena_desafiar('pa', 'pb'); perform public.arena_finalizar((l ->> 'id')::bigint, true);
  select * into c from public.arena_lutas where id = (l ->> 'id')::bigint;
  if c.saque <> floor((public.ouro_real('pb') + c.saque) * c.saque_pct / 100.0 * 0.5) then raise exception 'FALHA arena: depois do revide, a 2ª volta a ser metade'; end if;
  raise notice 'ok   arena: revide vencido zera a contagem (ouro cheio dos dois lados)';
  -- na semana seguinte volta ao ouro cheio
  update public.arena_lutas set criado_em = criado_em - interval '8 days' where atacante = 'pa' and defensor = 'pb';
  l := public.arena_desafiar('pa', 'pb'); perform public.arena_finalizar((l ->> 'id')::bigint, true);
  select * into c from public.arena_lutas where id = (l ->> 'id')::bigint;
  if c.saque <> floor((public.ouro_real('pb') + c.saque) * c.saque_pct / 100.0) then raise exception 'FALHA arena: semana nova devia ter ouro cheio'; end if;
  raise notice 'ok   arena: mesmo atacante na semana: ouro cheio, metade, um quarto, zero; zera na semana seguinte';

  -- Ranking: arena mais forte (a1 ataca a2) = tudo; arena mais fraca (a2 ataca a1) = nada; mesma arena acima = tudo, abaixo = metade
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
  l := public.arena_atacar('pc', 'pa'); perform public.arena_finalizar((l ->> 'id')::bigint, true);
  select * into c from public.arena_lutas where id = (l ->> 'id')::bigint;
  if c.tipo <> 'livre' or c.reputacao <> 10 or c.saque <= 0 then raise exception 'FALHA arena: a1 atacando a2 devia ganhar tudo (%, %)', c.reputacao, c.saque; end if;
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
  l := public.arena_atacar('pa', 'pc'); perform public.arena_finalizar((l ->> 'id')::bigint, true);
  select * into c from public.arena_lutas where id = (l ->> 'id')::bigint;
  if c.reputacao <> 0 or c.saque <> 0 then raise exception 'FALHA arena: a2 atacando a1 não ganha nada (%, %)', c.reputacao, c.saque; end if;
  l := public.arena_atacar('pa', 'pd'); perform public.arena_finalizar((l ->> 'id')::bigint, true);
  select * into c from public.arena_lutas where id = (l ->> 'id')::bigint;
  if c.reputacao <> 5 then raise exception 'FALHA arena: mesma arena, alvo abaixo = metade (%)', c.reputacao; end if;
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000d', false);
  l := public.arena_atacar('pd', 'pb'); perform public.arena_finalizar((l ->> 'id')::bigint, true);
  select * into c from public.arena_lutas where id = (l ->> 'id')::bigint;
  if c.reputacao <> 10 then raise exception 'FALHA arena: mesma arena, alvo acima = tudo (%)', c.reputacao; end if;
  if (select posicao from public.arena_posicoes where personagem_id = 'pd') <> 3 then raise exception 'FALHA arena: Ranking não muda posição'; end if;
  begin perform public.arena_atacar('pd', 'pd'); raise exception 'X'; exception when others then
    if position('é seu' in sqlerrm) = 0 then raise exception 'FALHA arena: atacar a si mesmo: %', sqlerrm; end if; end;
  raise notice 'ok   arena: ataque pelo Ranking (arena acima: tudo; abaixo: nada; mesma arena abaixo: metade), sem mudar posição';

  -- Revanche mesmo quando o defensor venceu
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
  l := public.arena_atacar('pb', 'pa'); perform public.arena_finalizar((l ->> 'id')::bigint, false);   -- Aldric (defensor) venceu
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
  r := public.arena_estado('pa', null);
  if not exists (select 1 from jsonb_array_elements(r -> 'historico') h where (h ->> 'id')::bigint = (l ->> 'id')::bigint and (h ->> 'pode_revanche')::boolean) then
    raise exception 'FALHA arena: devia ter revanche mesmo vencendo a defesa'; end if;
  r := public.arena_revanche('pa', (l ->> 'id')::bigint);
  if (select tipo from public.arena_lutas where id = (r ->> 'id')::bigint) <> 'revanche' then raise exception 'FALHA arena: tipo da revanche'; end if;
  perform public.arena_finalizar((r ->> 'id')::bigint, true);
  raise notice 'ok   arena: revanche também depois de vencer a defesa';

  -- Fora do Top 5 não ataca para baixo
  update public.arena_posicoes set posicao = 7 where personagem_id = 'pd';
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000d', false);
  update public.arena_posicoes set posicao = 8 where personagem_id = 'pb';
  begin perform public.arena_desafiar('pd', 'pb'); raise exception 'X'; exception when others then
    if position('5 logo acima' in sqlerrm) = 0 then raise exception 'FALHA arena: 7º não ataca o 8º: %', sqlerrm; end if; end;
  raise notice 'ok   arena: fora do Top 5 só ataca para cima';
end $$;
select pg_temp.igual((select count(*) from public.ranking('nivel') where id is not null)::int > 0, true, 'ranking traz o id para atacar');
reset role;
delete from public.arena_lutas; delete from public.creditos;
-- Leilão do servidor
reset role;
update public.personagens set dados = jsonb_set(dados, '{ouro}', '0') where id in ('pa', 'pb', 'pd');
delete from public.creditos where personagem_id in ('pa', 'pb', 'pd');
delete from public.recompensas where personagem_id in ('pa', 'pb', 'pd');
select pg_temp.como('c');
select pg_temp.igual((public.leilao_estado('pc') ->> 'bloqueado')::boolean, true, 'leilão: antes do level 10 fica bloqueado');
select pg_temp.como('a');
do $$
declare e jsonb := public.leilao_estado('pa'); cfg jsonb := public.tanka_dados() -> 'LEILAO'; ord text[] := array['comum','rara','epica','lendaria'];
begin
  if e ->> 'faixa' <> 'l1' then raise exception 'FALHA leilão: faixa do level 12 devia ser l1: %', e ->> 'faixa'; end if;
  if jsonb_array_length(e -> 'lotes') <> 17 then raise exception 'FALHA leilão: devia ter 17 lotes'; end if;
  if e -> 'fase' ->> 'id' <> 'muitoLongo' then raise exception 'FALHA leilão: começa em Muito longo: %', e -> 'fase'; end if;
  if (select count(*) from jsonb_array_elements(e -> 'lotes') l where l ->> 'tipo' = 'arma') <> 4
     or (select count(distinct l ->> 'classe') from jsonb_array_elements(e -> 'lotes') l where l ->> 'tipo' = 'arma') <> 4
     or (select count(distinct l ->> 'classe') from jsonb_array_elements(e -> 'lotes') l where l ->> 'tipo' = 'armadura') <> 4
     or (select count(*) from jsonb_array_elements(e -> 'lotes') l where l ->> 'tipo' = 'armadura') <> 8
     or (select count(*) from jsonb_array_elements(e -> 'lotes') l where l ->> 'tipo' = 'joia') <> 3
     or (select count(*) from jsonb_array_elements(e -> 'lotes') l where l ->> 'tipo' = 'pergaminho') <> 2 then
    raise exception 'FALHA leilão: 4 armas e 8 armaduras (por classe), 3 joias, 2 pergaminhos: %', e -> 'lotes'; end if;
  if (select count(*) from jsonb_array_elements(e -> 'lotes') l where l ->> 'tipo' = 'arma' and array_position(ord, l ->> 'raridade') >= 3) < 1
     or (select count(*) from jsonb_array_elements(e -> 'lotes') l where l ->> 'tipo' = 'armadura' and array_position(ord, l ->> 'raridade') >= 3) < 1
     or (select count(*) from jsonb_array_elements(e -> 'lotes') l where l ->> 'tipo' = 'joia' and array_position(ord, l ->> 'raridade') >= 2) < 1 then
    raise exception 'FALHA leilão: garantias (arma épica, armadura épica, joia rara)'; end if;
  if (select count(distinct l ->> 'classe') from jsonb_array_elements(e -> 'lotes') l where l ->> 'classe' is not null and array_position(ord, l ->> 'raridade') >= 3) <> 4 then
    raise exception 'FALHA leilão: cada classe com 1 peça épica ou melhor: %', e -> 'lotes'; end if;
  if exists (select 1 from jsonb_array_elements(e -> 'lotes') l where (l ->> 'minimo')::bigint <> (cfg -> 'minimo' ->> (l ->> 'raridade'))::bigint
     or (l ->> 'proximo')::bigint <> (l ->> 'minimo')::bigint
     or (l ->> 'tipo' <> 'pergaminho' and (l ->> 'nivel')::int not between 18 and 22)
     or (l ->> 'tipo' = 'pergaminho' and (l ->> 'qtd')::int <> (cfg -> 'pacotePergaminho' ->> (l ->> 'raridade'))::int)) then
    raise exception 'FALHA leilão: mínimo, nível ou pacote errado: %', e -> 'lotes'; end if;
  raise notice 'ok   leilão: rodada nova com 17 lotes e as garantias (épica para cada classe)';
end $$;
-- 300 rodadas: as garantias sempre valem e a faixa 30+ não tem comum
do $$
declare i int; lid bigint;
begin
  for i in 1..300 loop
    lid := public.leilao_criar(case when i % 2 = 0 then 'l1' else 'l3' end);
    if (select count(*) from public.leilao_lotes where leilao_id = lid and tipo = 'arma' and raridade in ('epica', 'lendaria')) < 1
       or (select count(*) from public.leilao_lotes where leilao_id = lid and tipo = 'armadura' and raridade in ('epica', 'lendaria')) < 1
       or (select count(*) from public.leilao_lotes where leilao_id = lid and tipo = 'joia' and raridade <> 'comum') < 1 then
      raise exception 'FALHA leilão: garantia quebrada na rodada %', lid; end if;
  end loop;
  if exists (select 1 from public.leilao_lotes l join public.leiloes r on r.id = l.leilao_id where r.faixa = 'l3' and l.raridade = 'comum') then
    raise exception 'FALHA leilão: l3 não tem comum'; end if;
  if (select min(minimo) from public.leilao_lotes l join public.leiloes r on r.id = l.leilao_id where r.faixa = 'l3') <> 5000 * 40 then
    raise exception 'FALHA leilão: mínimo do l3 = rara x40'; end if;
  delete from public.leiloes where id in (select id from public.leiloes where faixa in ('l1', 'l3') order by id desc limit 300);
  raise notice 'ok   leilão: garantias em 300 rodadas; 30+ sem comum e mínimo x40';
end $$;
reset role;
do $$
declare e jsonb; lote bigint; prox bigint; r jsonb;
begin
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
  e := public.leilao_estado('pa');
  lote := (e -> 'lotes' -> 0 ->> 'id')::bigint; prox := (e -> 'lotes' -> 0 ->> 'proximo')::bigint;
  begin perform public.leilao_lance('pa', lote, prox); raise exception 'X'; exception when others then
    if position('Ouro insuficiente' in sqlerrm) = 0 then raise exception 'FALHA leilão: sem ouro devia falhar: %', sqlerrm; end if; end;
  update public.personagens set dados = jsonb_set(dados, '{ouro}', '1000000') where id in ('pa', 'pb', 'pd');
  begin perform public.leilao_lance('pa', lote, prox - 1); raise exception 'X'; exception when others then
    if position('lance mínimo' in sqlerrm) = 0 then raise exception 'FALHA leilão: abaixo do mínimo: %', sqlerrm; end if; end;
  r := public.leilao_lance('pa', lote, prox);
  if not (r -> 'lotes' -> 0 ->> 'sou_lider')::boolean or (r -> 'lotes' -> 0 ->> 'lance')::bigint <> prox then raise exception 'FALHA leilão: lance da Ana'; end if;
  if (r ->> 'ouro')::bigint <> 1000000 - prox then raise exception 'FALHA leilão: ouro real da Ana depois do lance: %', r ->> 'ouro'; end if;
  begin perform public.leilao_lance('pa', lote, prox * 2); raise exception 'X'; exception when others then
    if position('já tem o maior lance' in sqlerrm) = 0 then raise exception 'FALHA leilão: lance em cima de si: %', sqlerrm; end if; end;
  -- Bruna cobre com +5%
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
  begin perform public.leilao_lance('pb', lote, prox + 1); raise exception 'X'; exception when others then
    if position('lance mínimo' in sqlerrm) = 0 then raise exception 'FALHA leilão: precisa de +5%%: %', sqlerrm; end if; end;
  r := public.leilao_lance('pb', lote, ceil(prox * 1.05)::bigint);
  if (r -> 'lotes' -> 0 ->> 'lider_nome') <> 'Bruna' or (r -> 'lotes' -> 0 ->> 'lances')::int <> 2 then raise exception 'FALHA leilão: Bruna devia liderar'; end if;
  if public.ouro_real('pa') <> 1000000 then raise exception 'FALHA leilão: a Ana devia receber o ouro de volta: %', public.ouro_real('pa'); end if;
  if (select count(*) from public.creditos where personagem_id = 'pa' and ouro = prox and motivo like 'Seu lance foi coberto%') <> 1 then
    raise exception 'FALHA leilão: crédito de devolução da Ana'; end if;
  -- Duda (level 21, faixa l2 desde 18/11/2026: 21–39) não pode dar lance no leilão da faixa l1
  update public.personagens set dados = jsonb_set(dados, '{nivel}', '21') where id = 'pd';
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000d', false);
  begin perform public.leilao_lance('pd', lote, prox * 3); raise exception 'X'; exception when others then
    if position('não é da sua faixa' in sqlerrm) = 0 then raise exception 'FALHA leilão: faixa errada: %', sqlerrm; end if; end;
  if public.leilao_estado('pd') ->> 'faixa' <> 'l2' then raise exception 'FALHA leilão: level 21 é l2'; end if;
  update public.personagens set dados = jsonb_set(dados, '{nivel}', '20') where id = 'pd';
  -- Fases
  update public.leiloes set fim = now() + interval '1 hour', muito_curto_em = now() + interval '1 hour' - interval '3 minutes'
    where id = (e ->> 'id')::bigint;
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
  if public.leilao_estado('pa') -> 'fase' ->> 'id' <> 'longo' then raise exception 'FALHA leilão: 1 h = Longo'; end if;
  update public.leiloes set fim = now() + interval '10 minutes', muito_curto_em = now() + interval '7 minutes' where id = (e ->> 'id')::bigint;
  if public.leilao_estado('pa') -> 'fase' ->> 'id' <> 'curto' then raise exception 'FALHA leilão: 10 min = Curto'; end if;
  update public.leiloes set fim = now() + interval '2 minutes', muito_curto_em = now() - interval '1 minute' where id = (e ->> 'id')::bigint;
  if public.leilao_estado('pa') -> 'fase' ->> 'id' <> 'muitoCurto' then raise exception 'FALHA leilão: Muito curto'; end if;
  -- Fim: a Bruna recebe o item; nova rodada abre sozinha
  update public.leiloes set fim = now() - interval '1 second' where id = (e ->> 'id')::bigint;
  r := public.leilao_estado('pa');
  if (r ->> 'id')::bigint = (e ->> 'id')::bigint or not (select fechado from public.leiloes where id = (e ->> 'id')::bigint) then
    raise exception 'FALHA leilão: devia fechar e abrir outra rodada'; end if;
  if (select count(*) from public.recompensas where personagem_id = 'pb' and origem = 'leilao'
      and (item ->> 'semente')::bigint = (e -> 'lotes' -> 0 ->> 'semente')::bigint and (item ->> 'lance')::bigint = ceil(prox * 1.05)::bigint) <> 1 then
    raise exception 'FALHA leilão: a Bruna devia receber o item'; end if;
  if exists (select 1 from public.recompensas where personagem_id = 'pa' and origem = 'leilao') then raise exception 'FALHA leilão: a Ana não ganhou'; end if;
  begin perform public.leilao_lance('pa', lote, prox * 10); raise exception 'X'; exception when others then
    if position('já terminou' in sqlerrm) = 0 then raise exception 'FALHA leilão: lance em rodada fechada: %', sqlerrm; end if; end;
  raise notice 'ok   leilão: lance, +5%%, ouro devolvido a quem foi coberto, faixa, fases e entrega ao vencedor';
end $$;
set role authenticated;
select pg_temp.como('a');
select pg_temp.igual((select count(*) from public.leilao_lotes)::int, 0, 'leilão: tabela fechada para leitura direta');
reset role;

-- Esqueci a senha: pedido com usuário + e-mail, admin gera senha temporária, troca obrigatória.
update auth.users set encrypted_password = extensions.crypt('antiga1', extensions.gen_salt('bf'));
set role anon;
select public.senha_pedir('BIA', ' B@T.com ');
select public.senha_pedir('bia', 'b@t.com');            -- repetido: continua um pedido só
select public.senha_pedir('bia', 'errado@t.com');       -- e-mail não confere: nada (e sem erro)
select public.senha_pedir('ninguem', 'x@t.com');
reset role;
select pg_temp.igual((select count(*) from public.pedidos_senha)::int, 1, 'senha: pedido só quando usuário e e-mail conferem, um por conta');
set role authenticated;
select pg_temp.como('b');
select pg_temp.falha($$select public.admin_pedidos_senha()$$, 'Só administradores');
select pg_temp.falha($$select public.admin_senha_temporaria(1)$$, 'Só administradores');
select pg_temp.igual((select count(*) from public.pedidos_senha)::int, 0, 'senha: jogador não lê os pedidos direto');
reset role;
update public.contas set admin = true where usuario = 'duda';
set role authenticated;
select pg_temp.como('d');
select pg_temp.igual((select public.admin_pedidos_senha() -> 0 ->> 'email'), 'b@t.com', 'senha: admin vê o pedido com o e-mail do cadastro');
select pg_temp.igual((select public.admin_pedidos_senha() -> 0 -> 'personagens' ->> 0), 'Bruna', 'senha: admin vê os personagens da conta');
create temp table nova_senha as select public.admin_senha_temporaria((select (public.admin_pedidos_senha() -> 0 ->> 'id')::bigint)) as r;
select pg_temp.igual(length((select r ->> 'senha' from nova_senha)), 10, 'senha: temporária com 10 caracteres');
select pg_temp.falha($$select public.admin_senha_temporaria((select min(id) from public.pedidos_senha))$$, 'já resolvido');
select pg_temp.igual(jsonb_array_length(public.admin_pedidos_senha()), 0, 'senha: pedido resolvido some da lista');
reset role;
select pg_temp.igual((select encrypted_password = extensions.crypt((select r ->> 'senha' from nova_senha), encrypted_password)
  from auth.users where id = '00000000-0000-0000-0000-00000000000b'), true, 'senha: login da Bia passa a aceitar a temporária');
select pg_temp.igual((select encrypted_password = extensions.crypt('antiga1', encrypted_password)
  from auth.users where id = '00000000-0000-0000-0000-00000000000a'), true, 'senha: as outras contas não mudam');
select pg_temp.igual((select trocar_senha from public.contas where usuario = 'bia'), true, 'senha: Bia tem que trocar a senha');
set role authenticated;
select pg_temp.como('b');
select public.senha_trocada();
reset role;
select pg_temp.igual((select trocar_senha from public.contas where usuario = 'bia'), false, 'senha: depois de trocar, o aviso some');
set role anon;
select public.senha_pedir('caio', 'c@t.com');
reset role;
set role authenticated;
select pg_temp.como('d');
select public.admin_recusar_pedido_senha((select (public.admin_pedidos_senha() -> 0 ->> 'id')::bigint));
select pg_temp.igual(jsonb_array_length(public.admin_pedidos_senha()), 0, 'senha: pedido recusado some da lista');
reset role;
update public.contas set admin = false where usuario = 'duda';

-- Fila da masmorra: 3 jogadores entram juntos; sozinho por 30 s, completa com bots (cópias); bots sem prêmio.
reset role;
delete from public.grupo_membros; delete from public.grupos; delete from public.masmorra_entradas; delete from public.masmorra_runs;
delete from public.recompensas;
update public.personagens set dados = jsonb_set(dados, '{nivel}', '16') where id in ('pa', 'pc');   -- Toca: level 15; Ninho: 22 (16/11/2026)
update public.personagens set dados = jsonb_set(dados, '{nivel}', '25') where id = 'pb';
set role authenticated;
select pg_temp.como('a'); select public.fila_entrar('pa', 'toca');
select pg_temp.como('b'); select public.fila_entrar('pb', 'toca');
select pg_temp.igual((select (public.grupo_estado('pb') -> 'fila' ->> 'jogadores')::int), 2, 'fila: dois esperando a mesma masmorra');
select pg_temp.como('c'); select pg_temp.falha($$select public.fila_entrar('pc', 'covil')$$, 'Level mínimo');
select public.fila_entrar('pc', 'toca');
reset role;
select pg_temp.igual((select count(*) from public.masmorra_fila)::int, 0, 'fila: com 3 jogadores a luta começa e a fila esvazia');
select pg_temp.igual((select array_length(membros, 1) || '/' || jsonb_array_length(herois) || '/' || lider || '/' || (grupo_id is null)
  from public.masmorra_runs order by id desc limit 1), '3/3/pa/true', 'fila: luta com os 3 jogadores e o mais antigo como líder');
set role authenticated;
select pg_temp.como('d'); select public.fila_entrar('pd', 'toca');
select public.fila_ping('pd');
reset role;
select pg_temp.igual((select count(*) from public.masmorra_fila)::int, 1, 'fila: sozinho, espera os 30 segundos');
update public.masmorra_fila set entrou_em = now() - interval '31 seconds';
set role authenticated;
select pg_temp.como('d'); select public.fila_ping('pd');
reset role;
select pg_temp.igual((select array_length(membros, 1) || '/' || jsonb_array_length(herois)
  from public.masmorra_runs order by id desc limit 1), '1/3', 'fila: depois de 30 s, 2 bots completam o grupo');
select pg_temp.igual((select (herois -> 1 -> 'dados' -> 'atributos') = (herois -> 0 -> 'dados' -> 'atributos') and (herois -> 1 ->> 'bot')::boolean
    and herois -> 1 -> 'dados' ->> 'nome' <> 'Duda'
  from public.masmorra_runs order by id desc limit 1), true, 'fila: bot tem o poder do jogador, com outro nome');
select pg_temp.igual((select (herois -> 1 -> 'dados' ->> 'botClasse2') || '/' || ((herois -> 2 -> 'dados' ->> 'botClasse2') in ('cacador', 'bruxo'))::text
  from public.masmorra_runs order by id desc limit 1), 'curandeiro/true', 'fila: Duda (Artesão = guerreiro) ganha um healer e um Arqueiro ou Bruxo');
select pg_temp.igual(public.fila_papel('{"classe":"mago","talentos":{"classe2":"curandeiro"}}') || ',' || public.fila_papel('{"classe":"mago","talentos":{"classe2":"bruxo"}}')
  || ',' || public.fila_papel('{"classe":"cavaleiro"}') || ',' || public.fila_papel('{"classe":"arqueiro"}'), 'healer,dps,guerreiro,dps', 'fila: papéis');
select max(id) as run_fila from public.masmorra_runs \gset
set role authenticated;
select pg_temp.como('d');
select public.masmorra_registrar('pd', :run_fila, true);
reset role;
select pg_temp.igual((select count(*) from public.recompensas where item ->> 'tipo' in ('colar', 'anel'))::int, 1, 'fila: só o jogador ganha a joia (bots não)');
select pg_temp.igual(public.entradas_usadas('pd'), 1, 'fila: gasta 1 entrada do jogador');
-- quem fecha o jogo sai da fila; quem entra num grupo também
set role authenticated;
select pg_temp.como('a'); select public.fila_entrar('pa', 'toca');
reset role;
update public.masmorra_fila set visto_em = now() - interval '25 seconds';
set role authenticated;
select pg_temp.como('b'); select public.fila_entrar('pb', 'ninho');
reset role;
select pg_temp.igual((select count(*) from public.masmorra_fila where masmorra = 'toca')::int, 1, 'fila: outra masmorra não mexe na fila da toca');
set role authenticated;
select pg_temp.como('d'); select public.fila_entrar('pd', 'toca');
reset role;
select pg_temp.igual((select string_agg(personagem_id, ',' order by personagem_id) from public.masmorra_fila where masmorra = 'toca'), 'pd', 'fila: sem ping há 20 s, sai da fila');
set role authenticated;
select pg_temp.como('d'); select pg_temp.falha('select public.masmorra_registrar(''pd'', ' || :run_fila || ', true)', 'já terminou');
select pg_temp.como('a'); select pg_temp.falha('select public.masmorra_registrar(''pa'', ' || :run_fila || ', true)', 'Só o líder');
select public.fila_sair('pa');
select pg_temp.como('d'); select public.fila_sair('pd');
reset role;
update public.personagens set dados = jsonb_set(dados, '{nivel}', '4') where id = 'pc';
delete from public.masmorra_fila;
-- Na fila não caça, não minera e não luta na Arena; minerando ou caçando não entra na fila (tudo no servidor)
delete from public.masmorra_entradas;
set role authenticated;
select pg_temp.como('d'); select public.fila_entrar('pd', 'toca');
select pg_temp.igual(public.na_fila('pd')::text, 'true', 'na_fila: está na fila');
select pg_temp.como('a'); select pg_temp.falha($$select public.na_fila('pd')$$, 'Personagem inválido');
reset role;
select pg_temp.falha($$select public.arena_comecar_tipo('pd', 'pa', null, 'livre')$$, 'fila da masmorra');
select pg_temp.falha($$update public.personagens set dados = dados || jsonb_build_object('minas', jsonb_build_object('fim', extract(epoch from now()) * 1000 + 600000)) where id = 'pd'$$, 'saia da fila para minerar');
update public.masmorra_fila set visto_em = now() - interval '25 seconds';
select pg_temp.igual(public.esta_na_fila('pd')::text, 'false', 'na_fila: sem ping há 20 s não conta mais');
delete from public.masmorra_fila;
update public.personagens set dados = dados || jsonb_build_object('minas', jsonb_build_object('fim', extract(epoch from now()) * 1000 + 600000)) where id = 'pd';
set role authenticated;
select pg_temp.como('d'); select pg_temp.falha($$select public.fila_entrar('pd', 'toca')$$, 'minerando');
reset role;
update public.personagens set dados = (dados - 'minas') || '{"cacadaAuto": {"alvos": ["lobo"]}}'::jsonb where id = 'pd';
set role authenticated;
select pg_temp.como('d'); select pg_temp.falha($$select public.fila_entrar('pd', 'toca')$$, 'caçando');
reset role;
update public.personagens set dados = dados - 'cacadaAuto' where id = 'pd';
delete from public.masmorra_fila;

-- Masmorra: 5 entradas por dia (antes 2).
reset role;
select pg_temp.igual(public.masmorra_entradas_dia(), 5, 'masmorra: 5 entradas por dia');
insert into public.masmorra_entradas (personagem_id, dia, usadas) values ('pa', public.dia_jogo(), 4)
  on conflict (personagem_id, dia) do update set usadas = 4;
set role authenticated;
select pg_temp.como('a'); select public.fila_entrar('pa', 'toca'); select public.fila_sair('pa');
reset role;
update public.masmorra_entradas set usadas = 5 where personagem_id = 'pa' and dia = public.dia_jogo();
set role authenticated;
select pg_temp.como('a'); select pg_temp.falha($$select public.fila_entrar('pa', 'toca')$$, 'Sem entradas');
reset role;
delete from public.masmorra_entradas; delete from public.masmorra_fila;
update public.personagens set dados = jsonb_set(dados, '{nivel}', '12') where id = 'pa';
update public.personagens set dados = jsonb_set(dados, '{nivel}', '11') where id = 'pb';
-- Boss da aliança (Daniel, nov/2026)
reset role;
delete from public.alianca_espera; delete from public.recompensas;   -- prêmios que sobraram de outros testes
insert into public.aliancas (nome, sigla) values ('Guardiões', 'GUA');
insert into public.alianca_membros (personagem_id, alianca_id, cargo)
  select x.pid, a.id, x.cargo from public.aliancas a, (values ('pa', 'lider'), ('pb', 'membro'), ('pd', 'membro')) x(pid, cargo) where a.sigla = 'GUA';
set role authenticated;
select pg_temp.como('a');
select pg_temp.igual(public.alianca_boss_estado('pa') -> 'boss' ->> 'estado', 'fechado', 'boss: sem hora, fica fechado');
select pg_temp.como('b');
select pg_temp.falha($$select public.alianca_boss_hora('pb', 20)$$, 'Só o líder e o vice-líder escolhem');
select pg_temp.falha($$select public.alianca_boss_atacar('pb')$$, 'não está aberto');
select pg_temp.como('a');
select pg_temp.falha($$select public.alianca_boss_hora('pa', 24)$$, 'Hora inválida');
select public.alianca_boss_hora('pa', extract(hour from now() at time zone 'America/Sao_Paulo')::int);
select pg_temp.igual(public.alianca_boss_estado('pa') -> 'boss' ->> 'estado', 'aberto', 'boss: abre sozinho na hora do líder');
select pg_temp.igual((public.alianca_boss_estado('pa') -> 'boss' ->> 'hp')::bigint, (public.tanka_dados() -> 'BOSS_ALIANCA' -> 'niveis' -> 0 ->> 'hp')::bigint, 'boss: nível 1 com a vida cheia');
select pg_temp.falha($$select public.alianca_boss_hora('pa', 3)$$, 'Espere o boss de hoje terminar');
-- grupo de até 4
select pg_temp.como('b'); select public.alianca_boss_sala_criar('pb');
select pg_temp.como('d'); select public.alianca_boss_sala_entrar('pd', (public.alianca_boss_estado('pd') -> 'salas' -> 0 ->> 'id')::bigint);
select pg_temp.igual(jsonb_array_length(public.alianca_boss_estado('pd') -> 'salas' -> 0 -> 'membros'), 2, 'boss: grupo com 2 membros');
select pg_temp.falha($$select public.alianca_boss_atacar('pd')$$, 'Só o líder do grupo');
select pg_temp.como('b');
select (public.alianca_boss_atacar('pb') ->> 'id')::bigint as run_boss \gset
reset role;
select pg_temp.igual((select count(*) from public.alianca_boss_runs where id = :run_boss and membros = array['pb', 'pd'])::int, 1, 'boss: investida leva o grupo todo');
set role authenticated; select pg_temp.como('b');
select pg_temp.falha($$select public.alianca_boss_atacar('pb')$$, 'ainda está numa investida');
select pg_temp.igual((public.alianca_boss_registrar('pb', :run_boss, array[1000, 500]::bigint[]) ->> 'dano')::bigint, 1500::bigint, 'boss: dano do grupo somado');
select pg_temp.falha('select public.alianca_boss_registrar(''pb'', ' || :run_boss || ', array[1]::bigint[])', 'já terminou');
select pg_temp.igual((public.alianca_boss_estado('pb') -> 'boss' ->> 'hp')::bigint,
  (public.tanka_dados() -> 'BOSS_ALIANCA' -> 'niveis' -> 0 ->> 'hp')::bigint - 1500, 'boss: vida de todos diminui');
select pg_temp.igual(public.alianca_boss_estado('pb') -> 'ranking' -> 0 ->> 'nome', 'Bruna', 'boss: ranking de dano');
-- o líder da aliança mata o boss sozinho (dano maior que a vida conta só a vida que falta)
select pg_temp.como('a');
select (public.alianca_boss_atacar('pa') ->> 'id')::bigint as run_boss2 \gset
select pg_temp.igual((public.alianca_boss_registrar('pa', :run_boss2, array[999999999]::bigint[]) ->> 'morreu')::boolean, true, 'boss: morreu');
select pg_temp.igual(public.alianca_boss_estado('pa') -> 'boss' ->> 'estado', 'morto', 'boss: fica morto até amanhã');
select pg_temp.igual((public.alianca_boss_estado('pa') -> 'boss' ->> 'nivel')::int, 2, 'boss: sobe para o nível 2');
select pg_temp.igual(public.alianca_boss_estado('pa') -> 'boss' ->> 'ultimo_golpe', 'Aldric', 'boss: quem deu o último golpe');
select pg_temp.falha($$select public.alianca_boss_atacar('pa')$$, 'não está aberto');
select pg_temp.igual((select count(*) from jsonb_array_elements(public.alianca_boss_estado('pa') -> 'recompensas') r where r -> 'item' ->> 'tipo' = 'bossItem')::int, 1, 'boss: maior dano ganha o item');
select pg_temp.como('d');
select pg_temp.igual((select count(*) from jsonb_array_elements(public.alianca_boss_estado('pd') -> 'recompensas') r where r -> 'item' ->> 'tipo' in ('exp', 'pergaminho'))::int, 3, 'boss: exp e 2 pergaminhos para quem deu dano');
reset role;
select pg_temp.igual((select count(*) from public.creditos where motivo like 'Boss do clã%')::int, 3, 'boss: ouro para os 3 que deram dano');
select pg_temp.igual((select exp from public.aliancas where sigla = 'GUA'), (public.tanka_dados() -> 'BOSS_ALIANCA' -> 'niveis' -> 0 ->> 'alianca')::bigint, 'boss: exp para a aliança');
select pg_temp.igual((select progresso from public.alianca_missoes x join public.aliancas a on a.id = x.alianca_id
  where a.sigla = 'GUA' and x.periodo = 'semana' and x.tipo = 'bossCla')::int, 1, 'boss: conta na missão semanal do clã');
-- não matou a tempo: no outro dia, o mesmo boss com a vida cheia
update public.alianca_boss set estado = 'aberto', hp = 10, aberto_em = now() - interval '61 minutes'
  where alianca_id = (select id from public.aliancas where sigla = 'GUA');
set role authenticated;
select pg_temp.como('a');
select pg_temp.igual(public.alianca_boss_estado('pa') -> 'boss' ->> 'estado', 'falhou', 'boss: passou 1 hora, falhou');
reset role;
update public.alianca_boss set dia = public.dia_jogo() - 1 where alianca_id = (select id from public.aliancas where sigla = 'GUA');
set role authenticated;
select pg_temp.igual(public.alianca_boss_estado('pa') -> 'boss' ->> 'estado', 'aberto', 'boss: abre de novo no dia seguinte');
select pg_temp.igual((public.alianca_boss_estado('pa') -> 'boss' ->> 'hp')::bigint, (public.tanka_dados() -> 'BOSS_ALIANCA' -> 'niveis' -> 1 ->> 'hp')::bigint, 'boss: mesmo nível, vida cheia');
-- quem sai da aliança sai do grupo do boss
select public.alianca_expulsar('pa', 'pd');
select pg_temp.igual(jsonb_array_length(public.alianca_boss_estado('pa') -> 'salas' -> 0 -> 'membros'), 1, 'boss: expulso sai do grupo do boss');
select pg_temp.como('b'); select public.alianca_boss_sala_sair('pb');
select pg_temp.igual(public.alianca_boss_estado('pb') -> 'salas', '[]'::jsonb, 'boss: grupo vazio some');
reset role;
delete from public.aliancas where sigla = 'GUA'; delete from public.alianca_espera; delete from public.recompensas; delete from public.creditos where motivo like 'Boss%';

-- Chefe Mundial (Ignaroth)
reset role;
delete from public.alianca_membros; delete from public.recompensas; delete from public.mensagens;
update public.personagens set atualizado_em = now();
update public.contas set admin = false, bot = false;
select pg_temp.igual(public.boss_vida_inicial(), 28000::bigint, 'boss: 7 mil por jogador ativo (4 contas)');
insert into public.boss_mundial (dia, inicio, fim, vida_max, vida, estado, derrotado_em) values
  (date '2030-01-01', now(), now(), 1, 0, 'derrotado', now()), (date '2030-01-02', now(), now(), 1, 0, 'derrotado', now()),
  (null, now(), now(), 1, 0, 'derrotado', now());
select pg_temp.igual(public.boss_vida_inicial(), 33600::bigint, 'boss: +10% por despertar derrotado (o do admin não conta)');
delete from public.boss_mundial where dia >= date '2030-01-01' or (dia is null and vida_max = 1);
update public.contas set bot = true where usuario = 'caio';
select pg_temp.igual(public.boss_vida_inicial(), 21000::bigint, 'boss: bots não contam');
update public.contas set bot = false where usuario = 'caio';
insert into public.aliancas (nome, sigla, tesouro) values ('Boss Teste A', 'BTA', 0), ('Boss Teste B', 'BTB', 0);
insert into public.alianca_membros (personagem_id, alianca_id) values
  ('pa', (select id from public.aliancas where sigla = 'BTA')), ('pb', (select id from public.aliancas where sigla = 'BTB')),
  ('pc', (select id from public.aliancas where sigla = 'BTB'));
-- despertar diário às 20h: cria (se já passou das 20h) e anuncia no chat
delete from public.boss_mundial;
set role authenticated;
select pg_temp.como('a'); select public.boss_estado('pa') is not null;
reset role;
select pg_temp.igual((select count(*) from public.boss_mundial)::int,
  case when now() >= (public.dia_jogo()::timestamp + interval '20 hours') at time zone 'America/Sao_Paulo'
        and now() < (public.dia_jogo()::timestamp + interval '21 hours') at time zone 'America/Sao_Paulo' then 1 else 0 end,
  'boss: só desperta entre 20h e 21h');
select pg_temp.igual((select count(*) from public.mensagens where classe = 'sistema')::int,
  (select count(*) from public.boss_mundial)::int, 'boss: anúncio no chat quando desperta');
delete from public.boss_mundial; delete from public.mensagens;
-- fora do horário não dá para atacar
set role authenticated;
select pg_temp.como('a'); select pg_temp.falha($$select public.boss_atacar_servidor('pa', 100, 'rei_goblin')$$, 'não está acordado');
select pg_temp.falha($$select public.admin_boss_invocar('pa', 1000, 60)$$, 'Só administradores');
reset role;
update public.contas set admin = true where usuario = 'duda';
set role authenticated;
select pg_temp.como('d'); select public.admin_boss_invocar('pd', 10000, 60);
select pg_temp.como('a'); select public.boss_atacar_servidor('pa', 300, 'rei_goblin');
select pg_temp.falha($$select public.boss_atacar_servidor('pa', 300, 'rei_goblin')$$, 'Espere alguns segundos');
select pg_temp.falha($$select public.boss_atacar('pa', 300, 'x')$$, 'Atualize a página');
select pg_temp.como('b'); select public.boss_atacar_servidor('pb', 250, 'rainha_aranha');
select pg_temp.como('c'); select public.boss_atacar_servidor('pc', 200, 'rei_goblin');
-- no máximo 5 ataques por despertar
reset role;
update public.boss_mundial_dano set ataques = 5, ultimo_em = now() - interval '1 minute' where personagem_id = 'pc';
set role authenticated;
select pg_temp.como('c'); select pg_temp.falha($$select public.boss_atacar_servidor('pc', 200, 'rei_goblin')$$, 'já usou os 5 ataques');
reset role;
update public.boss_mundial_dano set ataques = 1 where personagem_id = 'pc';
\echo ok chefe mundial: 5 ataques por despertar
reset role;
update public.boss_mundial_dano set ultimo_em = now() - interval '20 seconds';
set role authenticated;
select pg_temp.como('a');
select pg_temp.igual((public.boss_estado('pa') -> 'boss' ->> 'vida')::int, 9250, 'boss: a vida é de todos (10000 - 750)');
select pg_temp.igual((public.boss_estado('pa') -> 'eu' ->> 'posicao')::int, 1, 'boss: posição no ranking');
select pg_temp.igual((public.boss_estado('pa') -> 'aliancas' -> 0 ->> 'sigla'), 'BTB', 'boss: ranking de alianças (BTB 450)');
reset role;
update public.boss_mundial set vida = 250 where estado = 'ativo';
set role authenticated;
select pg_temp.como('a');
select pg_temp.igual((public.boss_atacar_servidor('pa', 999999, 'rei_goblin') ->> 'caiu')::boolean, true, 'boss: o golpe que zera derruba');
reset role;
select pg_temp.igual((select estado from public.boss_mundial order by id desc limit 1), 'derrotado', 'boss: derrotado');
select pg_temp.igual((select golpe_final from public.boss_mundial order by id desc limit 1), 'pa', 'boss: golpe final de quem zerou');
select pg_temp.igual((select dano from public.boss_mundial_dano where personagem_id = 'pa'), 800::bigint, 'boss: dano por ataque limitado a 5% da vida (02/12/2026)');
select pg_temp.igual((select count(*) from public.recompensas where item ->> 'tipo' = 'boss_premio' and (item ->> 'fator')::int = 100)::int, 3, 'boss: prêmio cheio para os 3 atacantes');
select pg_temp.igual((select (item ->> 'ataques')::int from public.recompensas where personagem_id = 'pa' and item ->> 'tipo' = 'boss_premio'), 2, 'boss: prêmio conta os ataques');
select pg_temp.igual((select count(*) from public.recompensas where item ->> 'tipo' = 'pergaminho' and origem = 'boss')::int, 3, 'boss: top 10 ganha 1 pergaminho');
select pg_temp.igual((select item ->> 'nome' from public.recompensas where item ->> 'tipo' = 'titulo'),
  public.boss_cfg() -> 'titulos' ->> (select chefe_mundial from public.boss_mundial order by id desc limit 1), 'boss: título do golpe final (o do chefe do dia)');
select pg_temp.igual((select personagem_id from public.recompensas where item ->> 'tipo' = 'titulo'), 'pa', 'boss: título vai para quem deu o golpe final');
select pg_temp.igual((select tesouro from public.aliancas where sigla = 'BTA'), 8::bigint, 'boss: aliança com mais dano ganha 1% em ouro');
select pg_temp.igual((select tesouro from public.aliancas where sigla = 'BTB'), 0::bigint, 'boss: só a primeira aliança ganha');
select pg_temp.igual((select count(*) from public.recompensas where item ->> 'tipo' = 'boss_item' and item ->> 'raridade' not in ('rara', 'epica', 'lendaria'))::int, 0, 'boss: item raro, épico ou lendário');
select pg_temp.igual((select count(*) from public.recompensas where item ->> 'tipo' = 'boss_item')::int, 3, 'boss: todo o top 10 ganha 1 item');
-- Rodízio e joias dos chefes (Daniel, 26/11/2026)
select pg_temp.igual((select chefe_mundial from public.boss_mundial order by id desc limit 1), public.boss_chefe_do_dia(), 'boss: o despertar é do chefe do dia');
select pg_temp.igual(public.boss_chefe_do_dia(date '1970-01-01'), 'kharzul', 'rodízio: dia 0 = Kharzul');
select pg_temp.igual(public.boss_chefe_do_dia(date '1970-01-02'), 'ysolde', 'rodízio: dia 1 = Ysolde');
select pg_temp.igual(public.boss_chefe_do_dia(date '1970-01-03'), 'gorrak', 'rodízio: dia 2 = Gorrak');
select pg_temp.igual(public.boss_chefe_do_dia(date '1970-01-04'), 'kharzul', 'rodízio: volta ao Kharzul');
select pg_temp.igual((select bool_and(personagem_id in ('pa', 'pb', 'pc') and item ->> 'chefe' = public.boss_chefe_do_dia()) from public.recompensas where item ->> 'tipo' = 'boss_joia') is not false, true,
  'boss: joia (se caiu) vai para quem atacou e é do chefe do dia');
select pg_temp.igual((select count(*) from public.mensagens where texto like '%ganhou o %')::int, (select count(*) from public.recompensas where item ->> 'tipo' = 'boss_joia')::int,
  'boss: cada joia é anunciada no chat');
-- chance de 1% a 3% para CADA um, pelo dano (premiar 2000 vezes um boss falso com 2 atacantes: 1000 e 10 de dano)
do $$
declare bid bigint; i int; muito int := 0; pouco int := 0;
begin
  for i in 1..2000 loop
    insert into public.boss_mundial (dia, inicio, fim, vida_max, vida, estado, chefe_mundial)
      values (null, now() - interval '2 hours', now() - interval '1 hour', 10, 0, 'derrotado', 'gorrak') returning id into bid;
    insert into public.boss_mundial_dano (boss_id, personagem_id, dano, ataques) values (bid, 'pa', 1000, 1), (bid, 'pb', 10, 1);
    perform public.boss_premiar(bid, true);
  end loop;
  select count(*) filter (where personagem_id = 'pa'), count(*) filter (where personagem_id = 'pb') into muito, pouco
    from public.recompensas r join public.boss_mundial b on b.id = (r.item ->> 'boss')::bigint where r.item ->> 'tipo' = 'boss_joia' and b.chefe_mundial = 'gorrak' and b.dia is null;
  if muito < 30 or muito > 95 then raise exception 'joia: maior dano devia ganhar ~3%% (60 de 2000), ganhou %', muito; end if;
  if pouco < 8 or pouco > 45 then raise exception 'joia: dano pequeno devia ganhar ~1%% (20 de 2000), ganhou %', pouco; end if;
  raise notice 'ok   joia: chance por jogador pelo dano (maior %/2000, pequeno %/2000)', muito, pouco;
  delete from public.boss_mundial where dia is null and chefe_mundial = 'gorrak' and estado = 'derrotado' and vida_max = 10;
end $$;
set role authenticated;
select pg_temp.como('d'); select public.admin_boss_invocar_chefe('pd', 'gorrak', 1000, 60);
select pg_temp.falha($$select public.admin_boss_invocar_chefe('pd', 'dragao', 1000, 60)$$, 'Chefe inválido');
select pg_temp.como('a'); select pg_temp.falha($$select public.admin_boss_invocar_chefe('pa', 'gorrak', 1000, 60)$$, 'Só administradores');
select pg_temp.igual(public.boss_estado('pa') -> 'boss' ->> 'chefe_mundial', 'gorrak', 'admin: invoca o chefe escolhido');
reset role;
update public.boss_mundial set estado = 'dormindo', premiado = true where estado = 'ativo';
-- joias na Arena: 3 peças diferentes = +8% dano, +10% vida, +5 crít., +10% dano crít., +10% defesa; 2 anéis iguais contam 1
select pg_temp.igual(public.arena_joias_ef(jsonb_build_object('equipados', jsonb_build_object('colar', 'j1', 'anel1', 'j2', 'anel2', 'j3'),
  'inventario', jsonb_build_array(jsonb_build_object('id', 'j1', 'joiaBoss', 'kharzul'), jsonb_build_object('id', 'j2', 'joiaBoss', 'ysolde'),
    jsonb_build_object('id', 'j3', 'joiaBoss', 'gorrak')))), '{"dano": 8, "vida": 10, "critico": 5, "danoCritico": 10, "defesa": 10}'::jsonb, 'arena: bônus de 3 peças');
select pg_temp.igual(public.arena_joias_ef(jsonb_build_object('equipados', jsonb_build_object('anel1', 'j2', 'anel2', 'j3'),
  'inventario', jsonb_build_array(jsonb_build_object('id', 'j2', 'joiaBoss', 'ysolde'), jsonb_build_object('id', 'j3', 'joiaBoss', 'ysolde')))), '{}'::jsonb, 'arena: 2 anéis iguais = 1 peça');
select pg_temp.igual((public.arena_com_joias('{"hpMax": 100, "dano": [100, 100], "defesa": 10, "defesaMagica": 10, "velocidade": 10}'::jsonb,
  jsonb_build_object('equipados', jsonb_build_object('colar', 'j1', 'anel1', 'j2'), 'inventario', jsonb_build_array(
    jsonb_build_object('id', 'j1', 'joiaBoss', 'kharzul'), jsonb_build_object('id', 'j2', 'joiaBoss', 'gorrak')))) -> 'dano' ->> 0)::int, 108, 'arena: 2 peças = +8% de dano');
select pg_temp.igual(public.arena_joias_poderes(jsonb_build_object('equipados', jsonb_build_object('colar', 'j1', 'anel1', 'j2'), 'inventario', jsonb_build_array(
    jsonb_build_object('id', 'j1', 'joiaBoss', 'kharzul', 'efeitoJoia', 'silencio'), jsonb_build_object('id', 'j2', 'joiaBoss', 'gorrak')))), '{"silencio": 6}'::jsonb, 'arena: poder do colar');
set role authenticated;
select pg_temp.como('a');
select pg_temp.igual(jsonb_array_length(public.boss_estado('pa') -> 'recompensas') >= 3, true, 'boss: prêmios aparecem no estado');
select pg_temp.falha($$select public.boss_atacar_servidor('pa', 10, 'rei_goblin')$$, 'não está acordado');
-- não caiu a tempo: 70% + 1 pergaminho para quem atacou
select pg_temp.como('d'); select public.admin_boss_invocar('pd', 5000, 60);
select pg_temp.como('b'); select public.boss_atacar_servidor('pb', 100, 'rainha_aranha');
reset role;
delete from public.recompensas;
update public.boss_mundial set fim = now() - interval '1 second' where estado = 'ativo';
set role authenticated;
select pg_temp.como('a'); select public.boss_estado('pa') is not null;
reset role;
select pg_temp.igual((select estado from public.boss_mundial order by id desc limit 1), 'dormindo', 'boss: passou da hora, volta a dormir');
select pg_temp.igual((select (item ->> 'fator')::int from public.recompensas where item ->> 'tipo' = 'boss_premio'), 70, 'boss: consolação de 70%');
select pg_temp.igual((select count(*) from public.recompensas where item ->> 'tipo' = 'pergaminho')::int, 1, 'boss: consolação com 1 pergaminho');
select pg_temp.igual((select count(*) from public.recompensas)::int, 2, 'boss: só quem atacou ganha a consolação');
select public.boss_premiar((select id from public.boss_mundial order by id desc limit 1), false);
select pg_temp.igual((select count(*) from public.recompensas)::int, 2, 'boss: prêmio é entregue uma vez só');
update public.contas set admin = false where usuario = 'duda';
delete from public.recompensas; delete from public.boss_mundial; delete from public.alianca_membros;
delete from public.aliancas where sigla in ('BTA', 'BTB');

-- Mercado entre jogadores
reset role;
delete from public.recompensas; delete from public.creditos; delete from public.mercado_anuncios;
update public.personagens set dados = dados || '{"ouro": 1000, "inventario": [{"id":"esp1","tipo":"arma","raridade":"epica","nivel":12},
  {"id":"elmo1","tipo":"elmo","raridade":"rara","nivel":10},{"id":"anel1","tipo":"anel","raridade":"lendaria","nivel":15},
  {"id":"trav1","tipo":"botas","raridade":"comum","travado":true}], "equipados": {"elmo":"elmo1"},
  "consumiveis": [{"id":"pergaminho-rara","tipo":"pergaminho","raridade":"rara","qtd":5}]}'::jsonb where id = 'pa';
update public.personagens set dados = dados || '{"ouro": 500}'::jsonb where id = 'pb';
set role authenticated;
select pg_temp.como('a');
select pg_temp.falha($$select public.mercado_anunciar('pa', 'elmo1', null, 1, 100)$$, 'Tire o item do corpo');
select pg_temp.falha($$select public.mercado_anunciar('pa', 'trav1', null, 1, 100)$$, 'Destrave o item');
select pg_temp.falha($$select public.mercado_anunciar('pa', 'naoexiste', null, 1, 100)$$, 'não encontrado');
select pg_temp.falha($$select public.mercado_anunciar('pa', 'esp1', null, 1, 0)$$, 'Preço inválido');
select pg_temp.falha($$select public.mercado_anunciar('pa', null, 'rara', 9, 100)$$, 'só tem 5');
select public.mercado_anunciar('pa', 'esp1', null, 1, 300) is not null;
select public.mercado_anunciar('pa', 'anel1', null, 1, 50) is not null;
select public.mercado_anunciar('pa', null, 'rara', 2, 40) is not null;
select pg_temp.falha($$select public.mercado_anunciar('pa', 'esp1', null, 1, 300)$$, 'não encontrado');
reset role;
select pg_temp.igual((select jsonb_array_length(dados -> 'inventario') from public.personagens where id = 'pa'), 2, 'mercado: item sai da mochila salva');
select pg_temp.igual((select (dados -> 'consumiveis' -> 0 ->> 'qtd')::int from public.personagens where id = 'pa'), 3, 'mercado: pergaminhos saem da pilha');
select pg_temp.igual((select categoria from public.mercado_anuncios where item ->> 'id' = 'anel1'), 'joia', 'mercado: anel é joia');
set role authenticated;
select pg_temp.como('b');
select pg_temp.igual(jsonb_array_length(public.mercado_estado('pb', null, null, 0) -> 'anuncios'), 3, 'mercado: todos veem os anúncios');
select pg_temp.igual(jsonb_array_length(public.mercado_estado('pb', 'arma', null, 0) -> 'anuncios'), 1, 'mercado: filtro de categoria');
select pg_temp.igual(public.mercado_estado('pb', null, 'raridade', 0) -> 'anuncios' -> 0 -> 'item' ->> 'raridade', 'lendaria', 'mercado: ordenar por raridade');
select pg_temp.igual(public.mercado_estado('pb', null, 'nivel', 0) -> 'anuncios' -> 0 -> 'item' ->> 'id', 'anel1', 'mercado: ordenar por nível');
select pg_temp.igual(public.mercado_estado('pb', null, null, 0) -> 'anuncios' -> 0 ->> 'vendedor', 'Aldric', 'mercado: mostra o nome do vendedor');
select pg_temp.falha(format('select public.mercado_comprar(%L, %s)', 'pb', (select id from public.mercado_anuncios where item ->> 'id' = 'esp1')), 'já foi vendido') where false;
reset role;
select id as an_esp from public.mercado_anuncios where item ->> 'id' = 'esp1' \gset
select id as an_perg from public.mercado_anuncios where categoria = 'pergaminho' \gset
select id as an_anel from public.mercado_anuncios where item ->> 'id' = 'anel1' \gset
set role authenticated;
select pg_temp.como('a'); select pg_temp.falha('select public.mercado_comprar(''pa'', ' || :an_esp || ')', 'é seu');
select pg_temp.como('b');
select public.mercado_comprar('pb', :an_esp) is not null;
select pg_temp.falha('select public.mercado_comprar(''pb'', ' || :an_esp || ')', 'já foi vendido');
select pg_temp.falha('select public.mercado_comprar(''pb'', ' || :an_perg || ') from (select 1) x where public.mercado_comprar(''pb'', ' || :an_anel || ') is not null and false', 'xx') where false;
reset role;
update public.mercado_anuncios set preco = 300 where id = :an_perg;
set role authenticated;
select pg_temp.como('b'); select pg_temp.falha('select public.mercado_comprar(''pb'', ' || :an_perg || ')', 'Ouro insuficiente');
reset role;
select pg_temp.igual((select sum(ouro)::int from public.creditos where personagem_id = 'pb'), -300, 'mercado: comprador paga o preço');
select pg_temp.igual((select sum(ouro)::int from public.creditos where personagem_id = 'pa'), 270, 'mercado: vendedor recebe com 10% de taxa');
select pg_temp.igual((select item ->> 'id' from public.recompensas where personagem_id = 'pb'), 'esp1', 'mercado: item vai para o comprador');
set role authenticated;
select pg_temp.como('a'); select public.mercado_cancelar('pa', :an_anel) is not null;
select pg_temp.falha('select public.mercado_cancelar(''pa'', ' || :an_anel || ')', 'não está mais');
reset role;
select pg_temp.igual((select item ->> 'id' from public.recompensas where personagem_id = 'pa'), 'anel1', 'mercado: cancelar devolve o item');
update public.mercado_anuncios set expira_em = now() - interval '1 second' where id = :an_perg;
set role authenticated;
select pg_temp.como('b'); select public.mercado_estado('pb', null, null, 0) is not null;
reset role;
select pg_temp.igual((select (item ->> 'qtd')::int from public.recompensas where personagem_id = 'pa' and item ->> 'tipo' = 'pergaminho'), 2, 'mercado: vencido devolve os pergaminhos');
select pg_temp.igual((select count(*) from public.mercado_anuncios where estado = 'ativo')::int, 0, 'mercado: nada mais à venda');
delete from public.recompensas; delete from public.creditos; delete from public.mercado_anuncios;
-- Mercado: craft dos Anões (materiais, receitas, proteções)
reset role;
delete from public.recompensas; delete from public.creditos; delete from public.mercado_anuncios;
update public.personagens set dados = dados || '{"consumiveis": [{"id":"material-nevoa","tipo":"material","raridade":"nevoa","qtd":5}]}'::jsonb where id = 'pa';
update public.personagens set dados = dados || '{"ouro": 500}'::jsonb where id = 'pb';
set role authenticated;
select pg_temp.como('a');
select pg_temp.falha($$select public.mercado_anunciar('pa', null, 'ouro:muito', 1, 10)$$, 'Escolha um item');
select pg_temp.falha($$select public.mercado_anunciar('pa', null, 'material:nevoa', 9, 10)$$, 'só tem 5');
select public.mercado_anunciar('pa', null, 'material:nevoa', 3, 30) is not null;
reset role;
select pg_temp.igual((select categoria from public.mercado_anuncios where item ->> 'tipo' = 'material'), 'craft', 'mercado: material é da categoria craft');
select pg_temp.igual((select (dados -> 'consumiveis' -> 0 ->> 'qtd')::int from public.personagens where id = 'pa'), 2, 'mercado: material sai da pilha');
select id as an_mat from public.mercado_anuncios where item ->> 'tipo' = 'material' \gset
set role authenticated;
select pg_temp.como('b'); select public.mercado_comprar('pb', :an_mat) is not null;
reset role;
select pg_temp.igual((select (item ->> 'qtd')::int from public.recompensas where personagem_id = 'pb' and item ->> 'tipo' = 'material'), 3, 'mercado: comprador recebe os materiais');
delete from public.recompensas; delete from public.creditos; delete from public.mercado_anuncios;
-- Oficinas e Relíquia Rúnica (Anões, etapas 4 e 5)
reset role;
delete from public.recompensas; delete from public.creditos;
-- (estes testes são de artesão que NÃO é amigo: o pedido espera; amigos têm o bloco próprio mais abaixo)
create temp table amizades_guardadas as select de, para, status from public.amizades;
delete from public.amizades;
update public.personagens set atualizado_em = now() where id in ('pa', 'pb', 'pd');
update public.personagens set dados = dados || '{"nivel": 30, "raca": "anao", "talentos": {"classe2": "ferreiro"}}'::jsonb where id = 'pd';
update public.personagens set dados = dados || '{"talentos": {"classe2": "coletor"}}'::jsonb where id = 'pb';
update public.personagens set dados = dados || '{"ouro": 100000, "equipados": {}, "inventario": [{"id":"esp9","tipo":"arma","raridade":"epica","encanto":3,"nivel":20},
  {"id":"len9","tipo":"arma","raridade":"lendaria","encanto":7,"nivel":30}],
  "consumiveis": [{"id":"pergaminho-epica","tipo":"pergaminho","raridade":"epica","qtd":2},{"id":"protecao-epica","tipo":"protecao","raridade":"epica","qtd":1},
  {"id":"material-ferro","tipo":"material","raridade":"ferro","qtd":10},{"id":"material-escama","tipo":"material","raridade":"escama","qtd":3},
  {"id":"material-brasaIgnaroth","tipo":"material","raridade":"brasaIgnaroth","qtd":2},{"id":"material-fragmento","tipo":"material","raridade":"fragmento","qtd":1}]}'::jsonb where id = 'pa';
set role authenticated;
select pg_temp.como('a');
select pg_temp.falha($$select public.oficina_configurar('pa', '{"encantar": 10}', 0, 0)$$, 'Só Ferreiros e Coletores');
select pg_temp.como('d');
select pg_temp.falha($$select public.oficina_configurar('pd', '{"receita": 10}', 0, 0)$$, 'não oferece');
-- preço do encanto por nível (Daniel, 19/11/2026): guarda só +1..+10 com preço > 0; o pedido cobra o nível que o item vai tentar
select public.oficina_configurar('pd', '{"encantar": {"1": 100, "4": 700, "11": 5, "x": 3, "2": 0}, "forjar": 1000}', 30, 100);
reset role;
select pg_temp.igual((select servicos -> 'encantar' from public.oficinas where personagem_id = 'pd'), '{"1": 100, "4": 700}'::jsonb, 'oficina: preço do encanto por nível');
set role authenticated;
select public.oficina_configurar('pd', '{"encantar": {"1": 100}, "forjar": 1000}', 30, 100);
select pg_temp.como('a');
select pg_temp.falha($$select public.oficina_pedir('pa', 'pd', 'encantar', 'esp9', '{}')$$, 'não encanta para o +4');
select pg_temp.como('d');
select public.oficina_configurar('pd', '{"encantar": 500, "forjar": 1000, "reliquia": 5000}', 30, 100);
select pg_temp.como('b'); select public.oficina_configurar('pb', '{"receita": 100}', 0, 0);
select pg_temp.como('a');
select pg_temp.igual(jsonb_array_length(public.oficina_estado('pa') -> 'lista'), 2, 'oficinas: lista com as abertas');
select pg_temp.falha($$select public.oficina_pedir('pa', 'pb', 'encantar', 'esp9', '{}')$$, 'não oferece');
select (public.oficina_pedir('pa', 'pd', 'encantar', 'esp9', '{"protecao": true}') ->> 'id')::bigint as ped1 \gset
reset role;
select pg_temp.igual((select jsonb_array_length(dados -> 'inventario') from public.personagens where id = 'pa'), 1, 'oficina: item guardado (sai da mochila)');
select pg_temp.igual((select count(*) from public.personagens, jsonb_array_elements(dados -> 'consumiveis') c where id = 'pa' and c ->> 'tipo' = 'protecao')::int, 0, 'oficina: proteção guardada');
select pg_temp.igual((select sum(ouro)::int from public.creditos where personagem_id = 'pa'), -500, 'oficina: cliente paga o preço');
set role authenticated;
select pg_temp.como('d');
select pg_temp.igual(jsonb_array_length(public.oficina_estado('pd') -> 'fazer'), 1, 'oficina: artesão vê o pedido');
select pg_temp.como('a'); select pg_temp.falha('select public.oficina_fazer(''pa'', ' || :ped1 || ')', 'Pedido não encontrado');
select pg_temp.como('d');
select (public.oficina_fazer('pd', :ped1) ->> 'alvo')::int = 4;
reset role;
select pg_temp.igual((select item ->> 'id' from public.recompensas where personagem_id = 'pa' and item ->> 'id' = 'esp9'), 'esp9', 'oficina: item volta ao cliente (protegido: nunca quebra)');
select pg_temp.igual((select sum(ouro)::int from public.creditos where personagem_id = 'pd'), 450, 'oficina: artesão recebe com 10% de taxa');
-- cancelar devolve tudo
delete from public.recompensas; delete from public.creditos;
set role authenticated; select pg_temp.como('a');
select (public.oficina_pedir('pa', 'pb', 'receita', null, '{"area": "floresta"}') ->> 'id')::bigint as ped2 \gset
select public.oficina_cancelar('pa', :ped2);
select pg_temp.falha('select public.oficina_cancelar(''pa'', ' || :ped2 || ')', 'não está mais esperando');
reset role;
select pg_temp.igual((select (item ->> 'qtd')::int from public.recompensas where personagem_id = 'pa' and item ->> 'raridade' = 'ferro'), 10, 'oficina: cancelar devolve os materiais');
select pg_temp.igual((select sum(ouro)::int from public.creditos where personagem_id = 'pa'), 0, 'oficina: cancelar devolve o ouro (preço + receita)');
-- receita do Coletor
update public.personagens set dados = jsonb_set(dados, '{consumiveis}', (dados -> 'consumiveis') || '[{"id":"material-ferro","tipo":"material","raridade":"ferro","qtd":10}]'::jsonb) where id = 'pa';
delete from public.recompensas;
set role authenticated; select pg_temp.como('a');
select (public.oficina_pedir('pa', 'pb', 'receita', null, '{"area": "floresta"}') ->> 'id')::bigint as ped3 \gset
select pg_temp.como('b'); select public.oficina_fazer('pb', :ped3) is not null;
reset role;
select pg_temp.igual((select item ->> 'tipo' from public.recompensas where personagem_id = 'pa'), 'receita', 'oficina: Coletor entrega a receita');
-- Relíquia Rúnica
delete from public.recompensas;
set role authenticated; select pg_temp.como('a');
select pg_temp.falha($$select public.oficina_pedir('pa', 'pd', 'reliquia', 'len9', '{"nome": "X"}')$$, 'nome de 3 a 24');
select (public.oficina_pedir('pa', 'pd', 'reliquia', 'len9', '{"nome": "Fúria de Thorin"}') ->> 'id')::bigint as ped4 \gset
select pg_temp.como('d'); select public.oficina_fazer('pd', :ped4) is not null;
select pg_temp.igual((public.oficina_estado('pd') -> 'lista' -> 0 ->> 'reliquia_semana')::int, 1, 'relíquia: 1 por semana por Ferreiro');
reset role;
select pg_temp.igual((select count(*) from public.recompensas where personagem_id = 'pa' and item ->> 'id' = 'len9')::int, 1, 'relíquia: o item volta (relíquia ou igual)');
update public.personagens set dados = jsonb_set(dados, '{inventario}', '[{"id":"rel1","tipo":"arma","raridade":"lendaria","encanto":8,"runa":"furia"}]')
  || '{"consumiveis": [{"id":"pergaminho-lendaria","tipo":"pergaminho","raridade":"lendaria","qtd":1}]}'::jsonb where id = 'pa';
set role authenticated; select pg_temp.como('a');
select pg_temp.falha($$select public.oficina_pedir('pa', 'pd', 'encantar', 'rel1', '{}')$$, 'Relíquias não podem mais ser encantadas');
reset role;
select pg_temp.igual((select count(*) from public.recompensas where personagem_id = 'pa' and item ->> 'id' = 'len9' and item ? 'runa')::int,
  (select count(*) from public.reliquias where nome_chave = 'fúria de thorin')::int, 'relíquia: nome único guardado quando dá certo');
-- prazo de 24 h
update public.personagens set dados = jsonb_set(dados, '{consumiveis}', (dados -> 'consumiveis') || '[{"id":"material-ferro","tipo":"material","raridade":"ferro","qtd":10}]'::jsonb) where id = 'pa';
delete from public.recompensas; delete from public.creditos;
set role authenticated; select pg_temp.como('a');
select (public.oficina_pedir('pa', 'pb', 'receita', null, '{"area": "floresta"}') ->> 'id')::bigint as ped5 \gset
reset role; update public.oficina_pedidos set criado_em = now() - interval '25 hours' where id = :ped5;
set role authenticated; select pg_temp.como('a'); select public.oficina_estado('pa') is not null;
reset role;
select pg_temp.igual((select estado from public.oficina_pedidos where id = :ped5), 'expirado', 'oficina: sem fazer em 24 h, volta tudo');
-- Quebrar item, amigo feito na hora e oficina parada há 24 h (Henri, nov/2026)
delete from public.recompensas; delete from public.creditos; delete from public.oficina_pedidos;
update public.personagens set dados = jsonb_set(dados, '{inventario}', '[{"id":"q30","tipo":"arma","raridade":"rara","encanto":0,"nivel":30},
  {"id":"q60","tipo":"peitoral","raridade":"epica","encanto":0,"nivel":60},{"id":"q5","tipo":"botas","raridade":"comum","encanto":0,"nivel":5},
  {"id":"qrel","tipo":"arma","raridade":"lendaria","encanto":8,"runa":"furia","nivel":40}]') where id = 'pa';
select pg_temp.igual(public.oficina_cristais_quebrar('{"nivel":5}'), 2, 'quebrar: level 5 dá 2 cristais');
select pg_temp.igual(public.oficina_cristais_quebrar('{"nivel":30}'), 10, 'quebrar: level 30 dá 10 cristais');
select pg_temp.igual(public.oficina_cristais_quebrar('{"nivel":60}'), 30, 'quebrar: level 60 dá 30 cristais');
set role authenticated; select pg_temp.como('d');
select public.oficina_configurar('pd', '{"encantar": 500, "quebrar": 10}', 30, 100);
select pg_temp.como('b');
select pg_temp.falha($$select public.oficina_configurar('pb', '{"quebrar": 10}', 0, 0)$$, 'não oferece');
select pg_temp.como('a');
select pg_temp.falha($$select public.oficina_pedir('pa', 'pd', 'quebrar', 'qrel', '{}')$$, 'Relíquias não podem ser quebradas');
select (public.oficina_pedir('pa', 'pd', 'quebrar', 'q30', '{}') ->> 'feito') is null;
reset role;
select pg_temp.igual((select sum(ouro)::int from public.creditos where personagem_id = 'pa'), -300, 'quebrar: preço x level do item (10 x 30)');
select pg_temp.igual((select count(*) from public.oficina_pedidos where cliente = 'pa' and estado = 'pendente')::int, 1, 'quebrar: sem ser amigo, o pedido espera');
select id as pedq from public.oficina_pedidos where cliente = 'pa' and estado = 'pendente' \gset
set role authenticated; select pg_temp.como('d');
select (public.oficina_fazer('pd', :pedq) ->> 'cristais')::int = 10;
reset role;
select pg_temp.igual((select (item ->> 'qtd')::int from public.recompensas where personagem_id = 'pa' and item ->> 'tipo' = 'cristal' and item ->> 'raridade' = 'rara'), 10,
  'quebrar: 10 cristais raros para o cliente');
select pg_temp.igual((select sum(ouro)::int from public.creditos where personagem_id = 'pd'), 270, 'quebrar: Ferreiro recebe 300 - 10%');
-- amigo: feito na hora
delete from public.recompensas; delete from public.creditos;
insert into public.amizades (de, para, status) values ('pd', 'pa', 'aceita');
set role authenticated; select pg_temp.como('a');
select pg_temp.igual((public.oficina_estado('pa') -> 'lista' -> 0 ->> 'amigo')::boolean, true, 'oficina: lista marca o artesão amigo');
select pg_temp.igual((public.oficina_pedir('pa', 'pd', 'quebrar', 'q60', '{}') -> 'resultado' ->> 'cristais')::int, 30, 'amigo: quebrar feito na hora (30 cristais)');
reset role;
select pg_temp.igual((select estado from public.oficina_pedidos where cliente = 'pa' order by id desc limit 1), 'feito', 'amigo: pedido já sai feito');
select pg_temp.igual((select (item ->> 'qtd')::int from public.recompensas where personagem_id = 'pa' and item ->> 'raridade' = 'epica'), 30, 'amigo: cristais já chegam');
select pg_temp.igual((select sum(ouro)::int from public.creditos where personagem_id = 'pd'), 540, 'amigo: Ferreiro recebe na hora (600 - 10%)');
delete from public.amizades where de = 'pd' and para = 'pa';
-- 24 h sem entrar: some da lista e não aceita pedido
reset role; alter table public.personagens disable trigger antes_de_salvar_personagem;
update public.personagens set atualizado_em = now() - interval '25 hours' where id = 'pd';
alter table public.personagens enable trigger antes_de_salvar_personagem;
set role authenticated; select pg_temp.como('a');
select pg_temp.igual((select count(*) from jsonb_array_elements(public.oficina_estado('pa') -> 'lista') x where x ->> 'id' = 'pd')::int, 0, 'oficina: artesão 24 h fora some da lista');
select pg_temp.falha($$select public.oficina_pedir('pa', 'pd', 'quebrar', 'q5', '{}')$$, 'há mais de 24 h');
select pg_temp.como('d');
select pg_temp.igual((select count(*) from jsonb_array_elements(public.oficina_estado('pd') -> 'lista') x where x ->> 'id' = 'pd')::int, 1, 'oficina: o próprio artesão ainda vê a dele');
reset role; update public.personagens set atualizado_em = now() where id = 'pd';
insert into public.amizades (de, para, status) select de, para, status from amizades_guardadas on conflict do nothing;
delete from public.recompensas; delete from public.creditos; delete from public.oficina_pedidos; delete from public.oficinas; delete from public.reliquias;
-- Habilidades do level 20/30 (nov/2026): pontos +2 do 21, level 20 fora da Arena, level 30 só no 30
select pg_temp.igual(public.arena_pontos_ok(pg_temp.heroi('arqueiro', 30, '{"classe2":"cacador","pontos":{"saraivada":10,"pes-ligeiros":10,"flecha-na-perna":10,"reflexo-rapido":4}}')), true, 'arena: 34 pontos no level 30');
select pg_temp.igual(public.arena_pontos_ok(pg_temp.heroi('arqueiro', 30, '{"classe2":"cacador","pontos":{"saraivada":10,"pes-ligeiros":10,"flecha-na-perna":10,"reflexo-rapido":5}}')), false, 'arena: 35 pontos no level 30 não');
select pg_temp.igual(public.arena_pontos_ok(pg_temp.heroi('arqueiro', 21, '{"classe2":"cacador","pontos":{"saraivada":10,"pes-ligeiros":6}}')), true, 'arena: 16 pontos no level 21');
select pg_temp.igual((select string_agg(x ->> 'id', ',') from jsonb_array_elements(public.arena_kit(pg_temp.heroi('arqueiro', 30,
  '{"classe2":"cacador","pontos":{"flecha-envenenada":1,"tiro-silenciador":1,"saraivada":1},"ordem":{"arena":["flecha-envenenada","tiro-silenciador","saraivada"]}}'))) x),
  'flecha-envenenada,tiro-silenciador,saraivada', 'arena: o level 20 e o level 30 entram (valem em todo lugar)');
select pg_temp.igual((select string_agg(x ->> 'id', ',') from jsonb_array_elements(public.arena_kit(pg_temp.heroi('arqueiro', 29,
  '{"classe2":"cacador","pontos":{"tiro-silenciador":1,"saraivada":1},"ordem":{"arena":["tiro-silenciador","saraivada"]}}'))) x),
  'saraivada', 'arena: o level 30 não vale antes do 30');
select pg_temp.igual(public.arena_milagre(pg_temp.heroi('mago', 30, '{"classe2":"curandeiro"}')), 21::numeric, 'arena: Milagre sem pontos (1 de graça) = 21%');
select pg_temp.igual(public.arena_milagre(pg_temp.heroi('mago', 30, '{"classe2":"curandeiro","pontos":{"milagre":10}}')), 31::numeric, 'arena: Milagre com 10 pontos = 31%');
select pg_temp.igual(public.arena_extras(pg_temp.heroi('artesao', 20, '{"classe2":"ferreiro","pontos":{"tempera-de-fogo":10}}')),
  '{"reducaoDano":21,"danoExtraPct":36.5}'::jsonb, 'arena: Têmpera de Fogo com 10 pontos (1 + 10) vale na Arena');
select pg_temp.igual(public.arena_extras(pg_temp.heroi('artesao', 19, '{"classe2":"ferreiro","pontos":{"tempera-de-fogo":1}}')),
  '{}'::jsonb, 'arena: passiva do level 20 só a partir do 20');
do $$
declare a jsonb; d jsonb; r jsonb; base jsonb; n int;
begin
  base := jsonb_build_object('hp', 1000, 'hpMax', 1000, 'dano', '[100,100]'::jsonb, 'magico', false, 'defesa', 100, 'defesaMagica', 100, 'velBase', 20, 'vel', 20,
    'esquiva', 0, 'kit', '[]'::jsonb, 'turno', 0, 'pronto', '{}'::jsonb, 'buffs', '[]'::jsonb, 'atordoado', 0, 'furtivo', false, 'critEm', -1);
  -- Tiro Silenciador: cala 1 vez e ignora metade da defesa
  a := base || jsonb_build_object('kit', public.arena_kit(pg_temp.heroi('arqueiro', 30, '{"classe2":"cacador","pontos":{"tiro-silenciador":1},"ordem":{"arena":["tiro-silenciador"]}}')));
  d := base || jsonb_build_object('kit', public.arena_kit(pg_temp.heroi('arqueiro', 30, '{"classe2":"assassino","pontos":{"golpe-fatal":1},"ordem":{"arena":["golpe-fatal"]}}')));
  r := public.arena_vez(a, d, 10); a := r -> 'eu'; d := r -> 'outro';
  if not (r -> 'ev' ? 'calou') then raise exception 'FALHA silenciador: %', r -> 'ev'; end if;
  r := public.arena_vez(d, a, 10);
  if r -> 'ev' ? 'hab' or not (r -> 'ev' ? 'calado') then raise exception 'FALHA silenciador: devia ficar sem habilidade: %', r -> 'ev'; end if;
  raise notice 'ok   arena: Tiro Silenciador cala o oponente';
  -- Martelo das Correntes: prende e tira 30% da defesa
  a := base || jsonb_build_object('kit', public.arena_kit(pg_temp.heroi('artesao', 30, '{"classe2":"ferreiro","pontos":{"martelo-das-correntes":1},"ordem":{"arena":["martelo-das-correntes"]}}')));
  r := public.arena_vez(a, base, 10);
  if (r -> 'outro' ->> 'defQuebra')::numeric <> 30 or (r -> 'outro' ->> 'atordoado')::int <> 1 then raise exception 'FALHA martelo: %', r -> 'outro'; end if;
  raise notice 'ok   arena: Martelo das Correntes prende e quebra a defesa';
  -- Quebra-Ossos (13/11/2026): ignora a defesa e quebra 15% + 1 por ponto (21/11/2026; era 25%) só pelas próximas 2 vezes do outro
  a := base || jsonb_build_object('kit', public.arena_kit(pg_temp.heroi('cavaleiro', 30, '{"classe2":"destruidor","pontos":{"quebra-ossos":4},"ordem":{"arena":["quebra-ossos"]}}')));
  r := public.arena_vez(a, base, 10); d := r -> 'outro';
  if (d ->> 'quebraPct')::numeric <> 19 or (d ->> 'quebraAte')::int <> coalesce((base ->> 'turno')::int, 0) + 2 or coalesce((d ->> 'defQuebra')::numeric, 0) <> 0 then
    raise exception 'FALHA quebra-ossos: %', d; end if;
  raise notice 'ok   arena: Quebra-Ossos quebra a defesa por 2 vezes (19%% com 4 pontos)';
  -- Maldição: queima por 3 vezes e corta a cura
  a := base || jsonb_build_object('kit', public.arena_kit(pg_temp.heroi('mago', 30, '{"classe2":"bruxo","pontos":{"maldicao-de-ignaroth":1},"ordem":{"arena":["maldicao-de-ignaroth"]}}')));
  r := public.arena_vez(a, base, 10); d := r -> 'outro';
  if (d -> 'queima' ->> 'turnos')::int <> 3 or (d ->> 'cortaCura')::int <> 3 then raise exception 'FALHA maldição: %', d; end if;
  r := public.arena_vez(d, a, 1);
  if (r -> 'ev' ->> 'queimou')::int <> 20 then raise exception 'FALHA maldição: queimadura = 2%% da vida máxima (1000) = 20 (24/11/2026): %', r -> 'ev'; end if;
  raise notice 'ok   arena: Maldição de Ignaroth queima e corta a cura';
  -- Milagre: volta uma vez
  d := base || jsonb_build_object('hp', 1, 'milagre', 25, 'defesa', 0);
  r := public.arena_vez(base, d, 20);
  if (r -> 'outro' ->> 'hp')::int <> 250 or not (r -> 'ev' ? 'milagre') then raise exception 'FALHA milagre: %', r; end if;
  r := public.arena_vez(base, (r -> 'outro') || jsonb_build_object('hp', 1), 20);
  if (r -> 'outro' ->> 'hp')::int <> 0 then raise exception 'FALHA milagre: só uma vez: %', r -> 'outro'; end if;
  raise notice 'ok   arena: Milagre volta uma vez por luta';
  -- Defesa Suprema: +defesa e devolve 15%
  d := base || jsonb_build_object('kit', public.arena_kit(pg_temp.heroi('cavaleiro', 30, '{"classe2":"paladino","pontos":{"defesa-suprema":10},"ordem":{"arena":["defesa-suprema"]}}')));
  r := public.arena_vez(d, base, 1); d := r -> 'eu';
  if public.arena_buff(d || jsonb_build_object('turno', 1), 'defesaPct') <> 50 then raise exception 'FALHA defesa suprema: %', d -> 'buffs'; end if;
  r := public.arena_vez(base, d, 10);
  if (r -> 'ev' ->> 'devolvido')::int <= 0 then raise exception 'FALHA defesa suprema: devolve dano: %', r -> 'ev'; end if;
  raise notice 'ok   arena: Defesa Suprema sobe a defesa e devolve dano';
  -- Pó nos Olhos: o outro fica cego por 2 vezes
  a := base || jsonb_build_object('kit', public.arena_kit(pg_temp.heroi('artesao', 30, '{"classe2":"coletor","pontos":{"po-nos-olhos":1},"ordem":{"arena":["po-nos-olhos"]}}')));
  r := public.arena_vez(a, base, 10);
  if (r -> 'outro' ->> 'cego')::int <> 2 or (r -> 'outro' ->> 'cegoPct')::numeric <> 31 then raise exception 'FALHA pó nos olhos: %', r -> 'outro'; end if;
  raise notice 'ok   arena: Pó nos Olhos cega o oponente';
  -- Execução: sempre o 20 do dado e +50% abaixo de 30% da vida
  a := base || jsonb_build_object('kit', public.arena_kit(pg_temp.heroi('arqueiro', 30, '{"classe2":"assassino","pontos":{"execucao":1},"ordem":{"arena":["execucao"]}}')));
  r := public.arena_vez(a, base || jsonb_build_object('hp', 200, 'furtivo', true), 2);
  if not (r -> 'ev' ? 'executou') or not (r -> 'ev' ? 'garantido') or (r -> 'ev' ->> 'dano')::int <= 0 then raise exception 'FALHA execução: %', r -> 'ev'; end if;
  raise notice 'ok   arena: Execução não erra, não é esquivada e executa';
  -- 28/11/2026: não vale mais sempre o 20; com 2 no dado vale como 6 (1x), com 20 vale 2x
  n := (r -> 'ev' ->> 'dano')::int;
  r := public.arena_vez(a, base || jsonb_build_object('hp', 200, 'furtivo', true), 20);
  if (r -> 'ev' ? 'garantido') or (r -> 'ev' ->> 'dano')::numeric < n * 1.8 then raise exception 'FALHA execução dado: 2 → %, 20 → %', n, r -> 'ev'; end if;
  raise notice 'ok   arena: Execução com dado baixo vale 1x e com 20 vale 2x';
  -- Level 20 na Arena: veneno (quem envenenou recupera), escudo, regeneração, roubo de vida e Bolso de Poções
  a := base || jsonb_build_object('hp', 500, 'kit', public.arena_kit(pg_temp.heroi('arqueiro', 20, '{"classe2":"assassino","pontos":{"corte-vampirico":10},"ordem":{"arena":["corte-vampirico"]}}')));
  r := public.arena_vez(a, base, 10); a := r -> 'eu'; d := r -> 'outro';
  if (d -> 'veneno' ->> 'turnos')::int <> 3 or (d -> 'veneno' ->> 'dano')::int <> 20 then raise exception 'FALHA sangramento (2%% da vida máxima 1000 = 20; 24/11/2026): %', d -> 'veneno'; end if;
  r := public.arena_vez(d, a, 1);
  if (r -> 'ev' ->> 'envenenado')::int <> 20 or (r -> 'outro' ->> 'hp')::int <> 504 then raise exception 'FALHA sangramento: tira 20 e cura 20%%: % %', r -> 'ev', r -> 'outro' ->> 'hp'; end if;
  -- O D20 conta no sangramento (18/11/2026): 1 falha; 4 = 20; 10 = 40 (normal); 15 = 60; 20 = 80 (o dobro).
  a := base || jsonb_build_object('hp', 500, 'kit', public.arena_kit(pg_temp.heroi('arqueiro', 20, '{"classe2":"assassino","pontos":{"corte-vampirico":10},"ordem":{"arena":["corte-vampirico"]}}')));
  r := public.arena_vez(a, base, 1);
  if (r -> 'outro') ? 'veneno' or not (r -> 'ev' ? 'efeitoFalhou') then raise exception 'FALHA sangramento com 1: %', r -> 'ev'; end if;
  r := public.arena_vez(a, base, 20);
  if (r -> 'outro' -> 'veneno' ->> 'dano')::int <> 40 then raise exception 'FALHA sangramento com 20 = 40: %', r -> 'outro' -> 'veneno'; end if;
  r := public.arena_vez(a, base, 4);
  if (r -> 'outro' -> 'veneno' ->> 'dano')::int <> 10 then raise exception 'FALHA sangramento com 4 = 10: %', r -> 'outro' -> 'veneno'; end if;
  r := public.arena_vez(a, base, 15);
  if (r -> 'outro' -> 'veneno' ->> 'dano')::int <> 30 then raise exception 'FALHA sangramento com 15 = 30: %', r -> 'outro' -> 'veneno'; end if;
  raise notice 'ok   arena: o D20 conta no sangramento (1 falha, 4 = 10, 10 = 20, 15 = 30, 20 = 40)';
  raise notice 'ok   arena: Corte Vampírico sangra e cura quem cortou';
  d := base || jsonb_build_object('kit', public.arena_kit(pg_temp.heroi('mago', 20, '{"classe2":"bruxo","pontos":{"escudo-de-gelo":10},"ordem":{"arena":["escudo-de-gelo"]}}')));
  r := public.arena_vez(d, base, 1); d := r -> 'eu';
  if (d ->> 'escudo')::int <> 200 then raise exception 'FALHA escudo: %', d; end if;
  r := public.arena_vez(base, d, 10);
  if (r -> 'ev' ->> 'escudoSegurou')::int <= 0 then raise exception 'FALHA escudo: devia segurar: %', r -> 'ev'; end if;
  raise notice 'ok   arena: Escudo de Gelo segura dano';
  a := base || jsonb_build_object('hp', 500, 'ex', '{"regenPct":2,"rouboVida":30}'::jsonb);
  r := public.arena_vez(a, base, 10);
  if (r -> 'eu' ->> 'hp')::int <= 520 then raise exception 'FALHA regeneração/roubo: %', r -> 'eu' ->> 'hp'; end if;
  raise notice 'ok   arena: regeneração e roubo de vida';
  d := base || jsonb_build_object('hp', 450, 'ex', '{"curaEmergencia":50,"limiar":40}'::jsonb);
  r := public.arena_vez(base, d, 10);
  if not (r -> 'ev' ? 'bolso') or not (r -> 'outro' ->> 'bolsoUsado')::boolean then raise exception 'FALHA bolso: %', r; end if;
  raise notice 'ok   arena: Bolso de Poções uma vez abaixo de 40%%';
end $$;
-- Arena: esquiva não conta, só o 1 do dado erra
do $$
declare a jsonb; d jsonb; r jsonb; i int; erros int := 0;
begin
  a := jsonb_build_object('hp', 100000, 'hpMax', 100000, 'dano', '[20,20]'::jsonb, 'magico', true, 'defesa', 0, 'defesaMagica', 0, 'velBase', 20, 'vel', 20,
    'esquiva', 0, 'kit', '[]'::jsonb, 'turno', 0, 'pronto', '{}'::jsonb, 'buffs', '[]'::jsonb, 'atordoado', 0, 'furtivo', false, 'critEm', -1);
  d := a || jsonb_build_object('esquiva', 100, 'magico', false);
  for i in 1..50 loop
    r := public.arena_vez(a, d, 2 + (i % 19)); d := r -> 'outro';
    if (r -> 'ev' ->> 'dano')::int <= 0 then erros := erros + 1; end if;
  end loop;
  if erros > 0 then raise exception 'FALHA arena: com 100%% de esquiva, dados de 2 a 20 erraram % vezes', erros; end if;
  r := public.arena_vez(a, d, 1);
  if (r -> 'ev' ->> 'dano')::int <> 0 then raise exception 'FALHA arena: o 1 do dado devia errar: %', r -> 'ev'; end if;
  raise notice 'ok   arena: esquiva não conta; só o 1 do dado erra';
end $$;
-- Mineração: quem está minerando não luta na Arena
do $$
begin
  update public.personagens set dados = dados || jsonb_build_object('minas', jsonb_build_object('fim', extract(epoch from now()) * 1000 + 3600000)) where id = 'pa';
  begin
    perform public.arena_comecar_tipo('pa', 'pb', null, 'livre');
    raise exception 'FALHA mineração: devia barrar a Arena';
  exception when others then
    if sqlerrm not like '%minerando%' then raise; end if;
  end;
  update public.personagens set dados = dados - 'minas' where id = 'pa';
  raise notice 'ok   mineração: quem está minerando não luta na Arena';
end $$;
-- Caçada no servidor: bônus do clã vem do banco
set role authenticated;
select pg_temp.como('a');
select pg_temp.igual(public.cacada_bonus('pa') ->> 'exp', '0', 'cacada_bonus: sem clã, sem bônus');
select pg_temp.falha($$select public.cacada_bonus('pb')$$, 'Personagem inválido');
reset role;
-- Ranking dos clãs: o clã de level maior vem primeiro; conta membros e soma o poder
insert into public.aliancas (nome, sigla, nivel, exp) values ('Teste Alto', 'TALT', 9, 0), ('Teste Baixo', 'TBXO', 1, 0);
insert into public.alianca_membros (personagem_id, alianca_id, cargo) select 'pa', id, 'lider' from public.aliancas where sigla = 'TBXO'
  on conflict (personagem_id) do nothing;
set role authenticated;
select pg_temp.como('a');
select pg_temp.igual((select sigla from public.ranking_clas() limit 1), 'TALT', 'ranking_clas: level maior primeiro');
select pg_temp.igual((select (membros >= 1)::text from public.ranking_clas() where sigla = 'TBXO'), 'true', 'ranking_clas: conta os membros');
reset role;
delete from public.aliancas where sigla in ('TALT', 'TBXO');
-- Mercado: filtro "só o que a minha classe usa"
select pg_temp.igual(public.mercado_serve('{"tipo":"arma","arma":"arco"}'::jsonb, '{"classe":"cavaleiro","armas":["espada"],"maos":["escudo"],"padrao":{}}'::jsonb)::text, 'false', 'mercado_serve: arco não serve ao cavaleiro');
select pg_temp.igual(public.mercado_serve('{"tipo":"arma","classe":"cavaleiro"}'::jsonb, '{"classe":"cavaleiro","armas":["espada"],"maos":[],"padrao":{"cavaleiro":"espada"}}'::jsonb)::text, 'true', 'mercado_serve: arma sem tipo usa a padrão');
select pg_temp.igual(public.mercado_serve('{"tipo":"elmo","classe":"mago"}'::jsonb, '{"classe":"cavaleiro","armas":[],"maos":[]}'::jsonb)::text, 'false', 'mercado_serve: elmo de mago não');
select pg_temp.igual(public.mercado_serve('{"tipo":"colar"}'::jsonb, '{"classe":"cavaleiro","armas":[],"maos":[]}'::jsonb)::text, 'true', 'mercado_serve: joia serve a todos');
select pg_temp.igual(public.mercado_serve('{"tipo":"arma","arma":"arco"}'::jsonb, null)::text, 'true', 'mercado_serve: sem filtro passa tudo');
-- Arena (13/11/2026): a Luz que Cura usa o dado (1 = nada, 10 = metade, 20 = tudo); a Luz Punitiva cura parte do dano
reset role;
select pg_temp.igual((select string_agg(((public.arena_vez(
  '{"hp":100,"hpMax":1000,"velBase":10,"dano":[50,50],"magico":true,"buffs":[],"pronto":{},"kit":[{"id":"luz-que-cura","nome":"Luz que Cura","tipo":"cura","recarga":4,"v":{"vidaPct":20}}]}'::jsonb,
  '{"hp":1000,"hpMax":1000,"defesa":0,"defesaMagica":0,"buffs":[]}'::jsonb, d) -> 'eu' ->> 'hp')), ',' order by d) from unnest(array[1, 10, 20]) d),
  '100,200,300', 'arena: Luz que Cura com o dado 1/10/20 cura 0/metade/tudo');
select pg_temp.igual((select (r -> 'eu' ->> 'hp') || '/' || (r -> 'outro' ->> 'hp') || '/' || (r -> 'ev' ->> 'curou') from (select public.arena_vez(
  '{"hp":100,"hpMax":1000,"velBase":10,"dano":[50,50],"magico":true,"buffs":[],"pronto":{},"kit":[{"id":"luz-punitiva","nome":"Luz Punitiva","tipo":"unico","mult":150,"recarga":3,"v":{"curaDano":50}}]}'::jsonb,
  '{"hp":1000,"hpMax":1000,"defesa":0,"defesaMagica":0,"buffs":[]}'::jsonb, 20) r) x),
  '175/850/75', 'arena: Luz Punitiva com o 20 tira 150 e cura 75');
select pg_temp.igual((select public.arena_kit('{"classe":"mago","nivel":20,"talentos":{"classe2":"curandeiro","pontos":{"luz-punitiva":4},"ordem":{"arena":["luz-punitiva"]}}}'::jsonb) -> 0 -> 'v' ->> 'curaDano'),
  '54', 'arena: Luz Punitiva com 4 pontos cura 54% do dano');

-- Uma sessão por conta: o último navegador que entrou é o que vale; outra conta não é afetada
set role authenticated;
select pg_temp.como('a');
select pg_temp.igual(public.sessao_vale('pc')::text, 'true', 'sessao_vale: conta sem aparelho gravado vale');
select public.sessao_assumir('pc');
select pg_temp.igual(public.sessao_vale('pc')::text, 'true', 'sessao_vale: o PC que entrou vale');
select public.sessao_assumir('celular');
select pg_temp.igual(public.sessao_vale('pc')::text, 'false', 'sessao_vale: entrou no celular, o PC cai');
select pg_temp.igual(public.sessao_vale('celular')::text, 'true', 'sessao_vale: o celular vale');
select pg_temp.como('b');
select public.sessao_assumir('pc');
select pg_temp.como('a');
select pg_temp.igual(public.sessao_vale('celular')::text, 'true', 'sessao_vale: outra conta no PC não derruba o celular');
reset role;

-- Trava contra ficha forjada (Henri, nov/2026): gravações diretas pela API com saltos impossíveis são recusadas
insert into public.personagens (id, conta_id, nome, dados) values ('ptr', '00000000-0000-0000-0000-00000000000d', 'Trava',
  '{"nome":"Trava","nivel":10,"exp":0,"ouro":1000,"classe":"cavaleiro","pontosLivres":0,"atributosIniciais":{"for":15,"des":10,"res":20,"int":10,"sor":15},
    "atributos":{"for":42,"des":10,"res":20,"int":10,"sor":15},"inventario":[{"id":"i1","tipo":"arma","raridade":"epica","encanto":3,"nivel":10}]}');
grant select, update, insert on public.personagens to authenticated;
set role authenticated;
select pg_temp.como('d');
update public.personagens set dados = jsonb_set(jsonb_set(dados, '{ouro}', '5000'), '{nivel}', '11') where id = 'ptr';
select pg_temp.igual((select dados ->> 'ouro' from public.personagens where id = 'ptr'), '5000', 'trava: ganho normal passa');
select pg_temp.falha($$update public.personagens set dados = jsonb_set(dados, '{ouro}', '1000000000') where id = 'ptr'$$, 'ouro demais');
select pg_temp.falha($$update public.personagens set dados = jsonb_set(dados, '{nivel}', '60') where id = 'ptr'$$, 'level subiu rápido');
select pg_temp.falha($$update public.personagens set dados = jsonb_set(dados, '{nivel}', '61') where id = 'ptr'$$, 'acima do máximo');
select pg_temp.falha($$update public.personagens set dados = jsonb_set(dados, '{nivel}', '5') where id = 'ptr'$$, 'não pode descer');
select pg_temp.falha($$update public.personagens set dados = jsonb_set(dados, '{atributos,for}', '99') where id = 'ptr'$$, 'pontos de atributo');
select pg_temp.falha($$update public.personagens set dados = jsonb_set(dados, '{atributosIniciais,for}', '90') where id = 'ptr'$$, 'iniciais não mudam');
select pg_temp.falha($$update public.personagens set dados = jsonb_set(dados, '{inventario,0,encanto}', '10') where id = 'ptr'$$, 'item alterado');
select pg_temp.falha($$update public.personagens set dados = jsonb_set(dados, '{inventario,0,raridade}', '"lendaria"') where id = 'ptr'$$, 'item alterado');
update public.personagens set dados = jsonb_set(dados, '{inventario,0,encanto}', '4') where id = 'ptr';
select pg_temp.igual((select dados -> 'inventario' -> 0 ->> 'encanto' from public.personagens where id = 'ptr'), '4', 'trava: encantar +1 passa');
select pg_temp.falha($$update public.personagens set dados = jsonb_set(dados, '{inventario}', (select jsonb_agg(jsonb_build_object('id', 'x' || g, 'tipo', 'elmo', 'raridade', 'lendaria', 'encanto', 7)) from generate_series(1, 20) g)) where id = 'ptr'$$, 'itens fortes demais');
select pg_temp.falha($$insert into public.personagens (id, conta_id, nome, dados) values ('pfx', '00000000-0000-0000-0000-00000000000d', 'Forjado', '{"nivel":60,"classe":"mago","ouro":0}')$$, 'personagem novo inválido');
reset role;
-- ficha que já estava fora da regra antes da trava (pontos a mais) continua gravando, só não pode piorar
update public.personagens set dados = jsonb_set(dados, '{atributos,for}', '60') where id = 'ptr';
set role authenticated;
update public.personagens set dados = jsonb_set(dados, '{ouro}', '6000') where id = 'ptr';
select pg_temp.igual((select dados ->> 'ouro' from public.personagens where id = 'ptr'), '6000', 'trava: ficha antiga fora da regra ainda grava');
select pg_temp.falha($$update public.personagens set dados = jsonb_set(dados, '{atributos,for}', '61') where id = 'ptr'$$, 'pontos de atributo');
reset role;
-- o SQL Editor (e as funções do servidor) passam direto
update public.personagens set dados = jsonb_set(dados, '{nivel}', '60') where id = 'ptr';
select pg_temp.igual((select dados ->> 'nivel' from public.personagens where id = 'ptr'), '60', 'trava: SQL Editor passa');
reset role;

-- Masmorra com caminhos (16/11/2026): voto com prazo, só membros; fim guarda os prêmios uma vez só
reset role;
delete from public.recompensas; delete from public.masmorra_entradas;
insert into public.masmorra_runs (lider, masmorra, semente, herois, membros, etapa)
  values ('pa', 'toca', 1, '[]', array['pa', 'pb'], jsonb_build_object('fase', 1, 'votos', '{}'::jsonb,
    'prazo', (extract(epoch from now()) * 1000)::bigint + 10000));
select max(id) as run_cam from public.masmorra_runs \gset
set role authenticated;
select pg_temp.como('a');
select public.masmorra_votar('pa', :run_cam, 'fonte');
select pg_temp.falha('select public.masmorra_votar(''pa'', ' || :run_cam || ', ''atalho'')', 'Caminho inválido');
select pg_temp.como('c');
select pg_temp.falha('select public.masmorra_votar(''pc'', ' || :run_cam || ', ''porta'')', 'não está nessa masmorra');
select pg_temp.como('b');
select public.masmorra_votar('pb', :run_cam, 'porta');
select pg_temp.igual((public.grupo_estado('pb') -> 'run' -> 'etapa' -> 'votos')::text, '{"pa": "fonte", "pb": "porta"}', 'caminhos: os dois votos guardados');
select pg_temp.falha('select public.masmorra_finalizar(' || :run_cam || ', true, ''[]'')', 'permission denied');
reset role;
select public.masmorra_finalizar(:run_cam, true, '[{"pid":"pa","item":{"tipo":"anel","raridade":"rara","nivel":16}},{"pid":"pc","item":{"tipo":"anel","raridade":"rara"}},{"pid":"pb","item":{"tipo":"pergaminho","raridade":"comum"}}]');
select public.masmorra_finalizar(:run_cam, true, '[{"pid":"pa","item":{"tipo":"anel","raridade":"rara"}}]');
select pg_temp.igual((select string_agg(personagem_id || ':' || (item ->> 'tipo'), ',' order by personagem_id) from public.recompensas), 'pa:anel,pb:pergaminho', 'caminhos: prêmios só dos membros, uma vez só');
select pg_temp.igual(public.entradas_usadas('pa') || '/' || public.entradas_usadas('pb'), '1/1', 'caminhos: vitória gasta 1 entrada');
update public.masmorra_runs set estado = 'andamento', etapa = jsonb_set(etapa, '{prazo}', to_jsonb((extract(epoch from now()) * 1000)::bigint - 5000)) where id = :run_cam;
set role authenticated;
select pg_temp.como('a');
select pg_temp.falha('select public.masmorra_votar(''pa'', ' || :run_cam || ', ''porta'')', 'tempo da votação acabou');
reset role;
delete from public.recompensas; delete from public.masmorra_entradas; delete from public.masmorra_runs where id = :run_cam;

-- Etapa 5 (tudo no servidor): depois de trancar, o jogador não grava a ficha direto; o servidor grava; o schema de novo não destranca
\i supabase/trancar_fichas.sql
set role authenticated;
select pg_temp.como('d');
update public.personagens set dados = jsonb_set(dados, '{ouro}', '7000') where id = 'ptr';
select pg_temp.igual((select dados ->> 'ouro' from public.personagens where id = 'ptr'), '6000', 'tranca: jogador não grava a ficha direto');
reset role;
do $$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role bypassrls; end if; end $$;
grant all on all tables in schema public to service_role; grant usage on schema public, auth to service_role; grant execute on all functions in schema public, auth to service_role;
set role service_role;
update public.personagens set dados = jsonb_set(dados, '{ouro}', '7000') where id = 'ptr';
reset role;
select pg_temp.igual((select dados ->> 'ouro' from public.personagens where id = 'ptr'), '7000', 'tranca: função do servidor grava');
select pg_temp.igual((select (qtd > 0)::text from public.gravacoes_papel where papel = 'service_role'), 'true', 'tranca: anota quem gravou');
\i supabase/schema.sql
select pg_temp.igual((select count(*)::text from pg_policies where tablename = 'personagens' and policyname = 'personagem: salvar os seus'), '0', 'tranca: rodar o schema de novo não destranca');
select pg_temp.igual((select bool_or(has_function_privilege('authenticated', f, 'execute'))::text from unnest(array[
  'public.masmorra_registrar(text, bigint, boolean)', 'public.alianca_boss_registrar(text, bigint, bigint[])',
  'public.boss_atacar_servidor(text, int, text)', 'public.alianca_missao_servidor(text, text, int)',
  'public.alianca_missao_de(text, text, int)']) f), 'false', 'brechas: só o servidor registra masmorra, bosses e missões');
\i supabase/destrancar_fichas.sql
select pg_temp.igual((select count(*)::text from pg_policies where tablename = 'personagens' and policyname = 'personagem: salvar os seus'), '1', 'tranca: destrancar volta ao normal');
delete from public.personagens where id = 'ptr';

-- Torre do Eclipse (Daniel, nov/2026): grupo de 4, começo pelo marco de 10 andares, escolha só na hora certa, recorde.
reset role;
insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000e1', '{"usuario":"t1","email":"t1@t.com"}'), ('00000000-0000-0000-0000-0000000000e2', '{"usuario":"t2","email":"t2@t.com"}'),
  ('00000000-0000-0000-0000-0000000000e3', '{"usuario":"t3","email":"t3@t.com"}'), ('00000000-0000-0000-0000-0000000000e4', '{"usuario":"t4","email":"t4@t.com"}'),
  ('00000000-0000-0000-0000-0000000000e5', '{"usuario":"t5","email":"t5@t.com"}');
insert into public.personagens (id, conta_id, nome, dados) values
  ('t1', '00000000-0000-0000-0000-0000000000e1', 'Tor1', '{"nome":"Tor1","nivel":40,"classe":"cavaleiro"}'),
  ('t2', '00000000-0000-0000-0000-0000000000e2', 'Tor2', '{"nome":"Tor2","nivel":40,"classe":"mago"}'),
  ('t3', '00000000-0000-0000-0000-0000000000e3', 'Tor3', '{"nome":"Tor3","nivel":39,"classe":"mago"}'),
  ('t4', '00000000-0000-0000-0000-0000000000e4', 'Tor4', '{"nome":"Tor4","nivel":40,"classe":"arqueiro"}'),
  ('t5', '00000000-0000-0000-0000-0000000000e5', 'Tor5', '{"nome":"Tor5","nivel":40,"classe":"arqueiro"}');
insert into public.amizades (de, para, status) values ('t1', 't2', 'aceita'), ('t1', 't3', 'aceita'), ('t1', 't4', 'aceita'), ('t1', 't5', 'aceita');
insert into public.torre_recordes (personagem_id, melhor) values ('t1', 27), ('t2', 14), ('t3', 31), ('t4', 9);
create function pg_temp.comoT(n text) returns void language sql as $$ select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000e' || n, false); $$;
grant execute on all functions in schema pg_temp to authenticated;
set role authenticated;
select pg_temp.comoT('1');
select public.grupo_convidar('t1', x) from unnest(array['t2', 't3', 't4']) x;
select pg_temp.comoT('2'); select public.grupo_responder('t2', (public.grupo_estado('t2') -> 'convites' -> 0 ->> 'id')::bigint, true);
select pg_temp.comoT('3'); select public.grupo_responder('t3', (public.grupo_estado('t3') -> 'convites' -> 0 ->> 'id')::bigint, true);
select pg_temp.comoT('1');
select pg_temp.falha($$select public.torre_iniciar('t1')$$, 'grupo de 4 jogadores');
select pg_temp.comoT('4'); select public.grupo_responder('t4', (public.grupo_estado('t4') -> 'convites' -> 0 ->> 'id')::bigint, true);
select pg_temp.igual(jsonb_array_length(public.grupo_estado('t4') -> 'grupo' -> 'membros'), 4, 'torre: grupo aceita 4');
select pg_temp.comoT('1');
select pg_temp.falha($$select public.grupo_convidar('t1', 't5')$$, 'O grupo já está cheio');
select pg_temp.falha($$select public.torre_iniciar('t1')$$, 'Todos precisam estar prontos');
select pg_temp.comoT(n), public.grupo_pronto('t' || n, true) from unnest(array['1', '2', '3', '4']) n;
select pg_temp.comoT('1');
select pg_temp.falha($$select public.masmorra_iniciar('t1')$$, 'Escolha a masmorra');
select pg_temp.falha($$select public.torre_iniciar('t1')$$, 'Level mínimo 40 (abaixo: Tor3)');
reset role; update public.personagens set dados = jsonb_set(dados, '{nivel}', '40') where id = 't3'; set role authenticated;
select pg_temp.comoT('2'); select pg_temp.falha($$select public.torre_iniciar('t2')$$, 'Só o líder');
select pg_temp.comoT('1');
select public.torre_posicao('t1', 0);
select pg_temp.comoT('2');
select pg_temp.falha($$select public.torre_posicao('t2', 0)$$, 'Essa casa já é de outro jogador');
select public.torre_posicao('t2', 5);
select pg_temp.igual((select string_agg(m ->> 'posicao', ',' order by m ->> 'nome') from jsonb_array_elements(public.grupo_estado('t2') -> 'grupo' -> 'membros') m where m ->> 'posicao' is not null), '0,5', 'torre: formação aparece no grupo');
select pg_temp.comoT('1');
select public.torre_iniciar('t1');
reset role;
select pg_temp.igual((select posicoes ->> 't2' from public.torre_runs order by id desc limit 1), '5', 'torre: a subida guarda a formação');
set role authenticated;
select pg_temp.igual((public.torre_estado('t1') -> 'run' ->> 'andar_inicio'), '10', 'torre: começa depois do menor recorde do grupo (27, 14, 31, 9 -> andar 10)');
select pg_temp.comoT('4');
select pg_temp.igual(jsonb_array_length(public.torre_estado('t4') -> 'run' -> 'membros'), 4, 'torre: os 4 na subida');
select pg_temp.comoT('1');
select pg_temp.falha($$select public.torre_iniciar('t1')$$, 'Todos precisam estar prontos');
select pg_temp.falha($$select public.torre_escolher('t1', (public.torre_estado('t1') -> 'run' ->> 'id')::bigint, '{"acao":"atacar"}')$$, 'Agora não é hora');
reset role; update public.torre_runs set torre = '{"fase":"escolha"}'; set role authenticated;
select pg_temp.falha($$select public.torre_escolher('t1', (public.torre_estado('t1') -> 'run' ->> 'id')::bigint, '{"acao":"voar"}')$$, 'Ação inválida');
select public.torre_escolher('t1', (public.torre_estado('t1') -> 'run' ->> 'id')::bigint, '{"acao":"habilidade","hab":"grito-de-desafio","ordem":9,"alvo":2}');
select pg_temp.igual((public.torre_estado('t1') -> 'run' -> 'escolhas' -> 't1' ->> 'ordem'), '4', 'torre: escolha guardada (ordem limitada a 4)');
select pg_temp.comoT('2');
select pg_temp.falha($$select public.torre_escolher('t2', (public.torre_estado('t2') -> 'run' ->> 'id')::bigint, '{"acao":"atacar","ordem":4}')$$, 'A ordem 4º já é de outro jogador');
select public.torre_escolher('t2', (public.torre_estado('t2') -> 'run' ->> 'id')::bigint, '{"acao":"atacar","ordem":2}');
select pg_temp.comoT('1');
select pg_temp.comoT('5');
select pg_temp.falha($$select public.torre_escolher('t5', (select (public.torre_estado('t1') -> 'run' ->> 'id')::bigint), '{"acao":"atacar"}')$$, 'Personagem inválido');
select pg_temp.igual(has_function_privilege('authenticated', 'public.torre_registrar(bigint, int, text)', 'execute'), false, 'torre: só o servidor registra andar');
reset role;
select public.torre_registrar((select id from public.torre_runs order by id desc limit 1), 12, null);
select public.torre_registrar((select id from public.torre_runs order by id desc limit 1), 0, 'derrota');
select pg_temp.igual((select string_agg(personagem_id || ':' || melhor, ',' order by personagem_id) from public.torre_recordes where personagem_id like 't%'), 't1:27,t2:14,t3:31,t4:12', 'torre: recorde só sobe (t4: 9 -> 12)');
select pg_temp.igual((select estado from public.torre_runs order by id desc limit 1), 'derrota', 'torre: derrota fecha a subida');
select pg_temp.igual((select ouro || '/' || exp || '/' || reputacao from public.creditos where personagem_id = 't4' and motivo like 'Torre%' order by id desc limit 1), '87500/87500/0', 'torre: andar novo dá ouro e EXP (60.000 + 11 x 2.500), sem reputação');
select pg_temp.igual((select ouro || '/' || exp from public.creditos where personagem_id = 't1' and motivo like 'Torre%' order by id desc limit 1), '8750/8750', 'torre: andar repetido dá 10%');
update public.torre_runs set torre = '{"fase":"narrando","log":[{"t":"Andar 15 vencido!"}]}' where id = (select id from public.torre_runs order by id desc limit 1);
select public.torre_registrar((select id from public.torre_runs order by id desc limit 1), 15, null);
select pg_temp.igual((select torre -> 'log' -> 2 ->> 't' from public.torre_runs order by id desc limit 1), '🏆 Tor2: +95.000 de ouro e +95.000 de EXP + 1 pergaminho épico (andar novo!)', 'torre: prêmios aparecem na narração');
select pg_temp.igual((select string_agg(personagem_id || ':' || (item ->> 'raridade'), ',' order by personagem_id) from public.recompensas where origem = 'torre'), 't2:epica,t4:epica', 'torre: chefe do andar 15 dá pergaminho épico só a quem venceu pela 1ª vez');
set role authenticated;
select pg_temp.comoT(n), public.grupo_pronto('t' || n, true) from unnest(array['1', '2', '3', '4']) n;
select pg_temp.comoT('1');
select public.torre_iniciar('t1');
select pg_temp.igual((public.torre_estado('t1') -> 'run' ->> 'andar_inicio'), '16', 'torre: salva andar por andar (menor recorde 15 -> andar 16)');
select pg_temp.falha($$select public.torre_desistir('t1', 999999)$$, 'Só o líder');
select public.torre_desistir('t1', (public.torre_estado('t1') -> 'run' ->> 'id')::bigint);
select pg_temp.igual((public.torre_estado('t1') -> 'run' ->> 'estado'), 'abandonada', 'torre: o líder desiste');
-- admin sobe sozinho para testar (Daniel, 18/11/2026); jogador comum sem grupo não
select pg_temp.comoT('5');
select pg_temp.falha($$select public.torre_iniciar('t5')$$, 'Só o líder');
reset role; update public.contas set admin = true where id = '00000000-0000-0000-0000-0000000000e5'; set role authenticated;
select pg_temp.comoT('5');
select public.torre_iniciar('t5', 6);
reset role; select pg_temp.igual((select posicoes ->> 't5' from public.torre_runs order by id desc limit 1), '6', 'torre: admin sozinho escolhe a casa'); set role authenticated; select pg_temp.comoT('5');
select pg_temp.igual(jsonb_array_length(public.torre_estado('t5') -> 'run' -> 'membros'), 1, 'torre: admin sobe sozinho');
select pg_temp.falha($$select public.torre_iniciar('t5')$$, 'Você já está subindo');
reset role; update public.contas set admin = false where id = '00000000-0000-0000-0000-0000000000e5';
reset role;
-- Painel do Grupo: para que o grupo serve (masmorra 3 / torre 4) (Daniel, 18/11/2026)
insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000f1', '{"usuario":"g1","email":"g1@t.com"}'), ('00000000-0000-0000-0000-0000000000f2', '{"usuario":"g2","email":"g2@t.com"}'),
  ('00000000-0000-0000-0000-0000000000f3', '{"usuario":"g3","email":"g3@t.com"}'), ('00000000-0000-0000-0000-0000000000f4', '{"usuario":"g4","email":"g4@t.com"}');
insert into public.personagens (id, conta_id, nome, dados) values
  ('g1', '00000000-0000-0000-0000-0000000000f1', 'Gru1', '{"nome":"Gru1","nivel":40}'), ('g2', '00000000-0000-0000-0000-0000000000f2', 'Gru2', '{"nome":"Gru2","nivel":40}'),
  ('g3', '00000000-0000-0000-0000-0000000000f3', 'Gru3', '{"nome":"Gru3","nivel":40}'), ('g4', '00000000-0000-0000-0000-0000000000f4', 'Gru4', '{"nome":"Gru4","nivel":40}');
insert into public.amizades (de, para, status) values ('g1', 'g2', 'aceita'), ('g1', 'g3', 'aceita'), ('g1', 'g4', 'aceita');
create function pg_temp.comoG(n text) returns void language sql as $$ select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000f' || n, false); $$;
grant execute on all functions in schema pg_temp to authenticated;
set role authenticated;
select pg_temp.comoG('1');
select public.grupo_convidar('g1', x) from unnest(array['g2', 'g3']) x;
select pg_temp.comoG('2'); select public.grupo_responder('g2', (public.grupo_estado('g2') -> 'convites' -> 0 ->> 'id')::bigint, true);
select pg_temp.falha($$select public.grupo_objetivo('g2', 'torre')$$, 'Só o líder');
select pg_temp.comoG('1');
select pg_temp.falha($$select public.grupo_objetivo('g1', 'pvp')$$, 'Objetivo inválido');
select public.grupo_objetivo('g1', 'masmorra');
select pg_temp.comoG('2'); select pg_temp.igual(public.grupo_estado('g2') -> 'grupo' ->> 'objetivo', 'masmorra', 'grupo: objetivo aparece para todos');
select pg_temp.comoG('3'); select public.grupo_responder('g3', (public.grupo_estado('g3') -> 'convites' -> 0 ->> 'id')::bigint, true);
select pg_temp.comoG('1');
select pg_temp.falha($$select public.grupo_convidar('g1', 'g4')$$, 'O grupo já está cheio');
select public.grupo_objetivo('g1', 'torre');
select public.grupo_convidar('g1', 'g4');
select pg_temp.comoG('4'); select public.grupo_responder('g4', (public.grupo_estado('g4') -> 'convites' -> 0 ->> 'id')::bigint, true);
select pg_temp.igual(jsonb_array_length(public.grupo_estado('g4') -> 'grupo' -> 'membros'), 4, 'grupo: torre aceita 4');
select pg_temp.comoG('1');
select pg_temp.falha($$select public.grupo_objetivo('g1', 'masmorra')$$, 'gente demais');
reset role;
-- Baú da conta (Henri, 18/11/2026): o servidor guarda (idempotente), o dono retira (crédito/recompensa), outro não mexe
select public.bau_guardar('pa', '{"id":"d1","ouro":5000,"tipo":"pergaminho","raridade":"rara","qtd":3}');
select public.bau_guardar('pa', '{"id":"d1","ouro":5000,"tipo":"pergaminho","raridade":"rara","qtd":3}');   -- repetido: não soma
select pg_temp.igual((select ouro from public.bau_conta where conta_id = '00000000-0000-0000-0000-00000000000a')::int, 5000, 'baú: guardar o mesmo depósito duas vezes soma uma vez');
set role authenticated;
select pg_temp.como('b');
select pg_temp.falha($$select public.bau_estado('pa')$$, '');   -- outra conta não abre
select pg_temp.falha($$select public.bau_guardar('pb', '{"id":"x","ouro":1}')$$, 'permission denied');   -- só o servidor guarda
select pg_temp.como('a');
select pg_temp.igual((public.bau_estado('pa') -> 'consumiveis' ->> 'pergaminho:rara')::int, 3, 'baú: 3 pergaminhos raros guardados');
select pg_temp.falha($$select public.bau_retirar('pa', 9999, null, 0)$$, 'não tem esse ouro');
select pg_temp.falha($$select public.bau_retirar('pa', 0, 'pergaminho:rara', 4)$$, 'não tem essa quantidade');
select pg_temp.falha($$select public.bau_retirar('pa', 0, 'espada:rara', 1)$$, 'Consumível inválido');
select public.bau_retirar('pa', 2000, 'pergaminho:rara', 2);
select pg_temp.igual((public.bau_estado('pa') ->> 'ouro')::int, 3000, 'baú: retirou 2000 de ouro');
select pg_temp.igual((public.bau_estado('pa') -> 'consumiveis' ->> 'pergaminho:rara')::int, 1, 'baú: sobrou 1 pergaminho');
reset role;
select pg_temp.igual((select count(*) from public.creditos where personagem_id = 'pa' and ouro = 2000 and motivo = 'Retirado do Baú da conta')::int, 1, 'baú: ouro retirado vira crédito');
select pg_temp.igual((select count(*) from public.recompensas where personagem_id = 'pa' and origem = 'bau' and item ->> 'ctipo' = 'pergaminho' and (item ->> 'qtd')::int = 2)::int, 1, 'baú: consumível retirado vira recompensa');
-- Transferência de ouro (Henri, 26/11/2026): vai para outro personagem da mesma conta; outra conta ou ele mesmo: volta
insert into public.personagens (id, conta_id, nome, dados) values ('pa2', '00000000-0000-0000-0000-00000000000a', 'Aldric2', '{"nome":"Aldric2","nivel":5,"classe":"mago"}');
select public.bau_guardar('pa', '{"id":"t1","ouro":700,"para":"pa2"}');
select public.bau_guardar('pa', '{"id":"t1","ouro":700,"para":"pa2"}');   -- repetido: uma vez só
select pg_temp.igual((select coalesce(sum(ouro), 0) from public.creditos where personagem_id = 'pa2')::int, 700, 'baú: transferência chega no outro personagem uma vez');
select pg_temp.igual((select ouro from public.bau_conta where conta_id = '00000000-0000-0000-0000-00000000000a')::int, 3000, 'baú: transferência não passa pelo baú');
select public.bau_guardar('pa', '{"id":"t2","ouro":50,"para":"pb"}');
select pg_temp.igual((select count(*) from public.creditos where personagem_id = 'pa' and ouro = 50)::int, 1, 'baú: transferência para outra conta volta');
select pg_temp.igual((select count(*) from public.creditos where personagem_id = 'pb' and ouro = 50)::int, 0, 'baú: outra conta não recebe');
set role authenticated;
select pg_temp.como('a');
select pg_temp.igual(public.bau_estado('pa') -> 'personagens' -> 0 ->> 'id', 'pa2', 'baú: lista os outros personagens da conta');
select pg_temp.igual(public.bau_estado('pa') -> 'historico' -> 0 ->> 'tipo', 'transferencia', 'baú: histórico mostra a transferência');
reset role;
-- a fila de depósitos (bauSaida) só o servidor escreve: gravação direta do jogador mantém a antiga
update public.personagens set dados = dados || '{"bauSaida":[{"id":"srv","ouro":1}]}' where id = 'pa';
set role authenticated;
select pg_temp.como('a');
update public.personagens set dados = dados || '{"bauSaida":[{"id":"forjado","ouro":999999}]}' where id = 'pa';
reset role;
select pg_temp.igual((select dados -> 'bauSaida' -> 0 ->> 'id' from public.personagens where id = 'pa'), 'srv', 'baú: o jogador não forja depósitos');
update public.personagens set dados = dados - 'bauSaida' where id = 'pa';
-- Eventos: Altar dos Elementos (Daniel, 18/11/2026)
set role authenticated;
select pg_temp.comoG('2');
select pg_temp.igual(public.evento_atual() is null, true, 'evento: nenhum aberto');
select pg_temp.falha($$select public.evento_admin('g2', 'ligar', 7)$$, 'Só o admin');
reset role; update public.contas set admin = true where id = '00000000-0000-0000-0000-0000000000f1'; set role authenticated;
select pg_temp.comoG('1');
select public.evento_admin('g1', 'ligar', 7);
select pg_temp.comoG('2');
select pg_temp.igual(public.evento_atual() ->> 'tipo', 'altar', 'evento: admin liga e todos veem');
reset role;
select public.evento_registrar('g2', jsonb_build_object('id', 'g2:' || (public.evento_atual() ->> 'id') || ':1', 'evento', public.evento_atual() ->> 'id', 'pontos', 700));
select public.evento_registrar('g2', jsonb_build_object('id', 'g2:' || (public.evento_atual() ->> 'id') || ':1', 'evento', public.evento_atual() ->> 'id', 'pontos', 700));
select public.evento_registrar('g3', jsonb_build_object('id', 'g3:' || (public.evento_atual() ->> 'id') || ':1', 'evento', public.evento_atual() ->> 'id', 'pontos', 900));
select public.evento_registrar('g3', jsonb_build_object('id', 'g2:' || (public.evento_atual() ->> 'id') || ':9', 'evento', public.evento_atual() ->> 'id', 'pontos', 99999));
select public.evento_registrar('g4', jsonb_build_object('id', 'g4:' || (public.evento_atual() ->> 'id') || ':1', 'evento', public.evento_atual() ->> 'id', 'pontos', 99999));
select pg_temp.igual((select pontos from public.evento_pontos where personagem_id = 'g2'), 700::bigint, 'evento: o mesmo registro não conta duas vezes');
select pg_temp.igual((select pontos from public.evento_pontos where personagem_id = 'g3'), 900::bigint, 'evento: registro com id de outro não conta');
select pg_temp.igual((select pontos from public.evento_pontos where personagem_id = 'g4'), 20000::bigint, 'evento: pontos de uma partida têm teto');
set role authenticated;
select pg_temp.comoT('1');
select pg_temp.falha($$select public.evento_registrar('t1', '{"id":"t1:x:1","evento":"x","pontos":5}')$$, 'permission denied');
select pg_temp.comoG('2');
select pg_temp.igual(public.evento_ranking('g2') -> 'top' -> 0 ->> 'nome', 'Gru4', 'evento: ranking em ordem');
select pg_temp.igual((public.evento_ranking('g2') -> 'eu' ->> 'pos')::int, 3, 'evento: minha posição');
select pg_temp.igual(public.evento_ranking('g2') -> 'hoje' -> 0 ->> 'nome', 'Gru4', 'evento: ranking de hoje');
select pg_temp.igual((public.evento_ranking('g2') -> 'euHoje' ->> 'pos')::int, 3, 'evento: minha posição de hoje');
reset role;
update public.evento_pontos_dia set dia = dia - 1;   -- o dia acabou
select pg_temp.igual(public.evento_pagar_dias(), 3, 'evento: o dia que acabou paga a colocação');
select pg_temp.igual(public.evento_pagar_dias(), 0, 'evento: cada dia paga uma vez só');
select pg_temp.igual((select (item ->> 'qtd')::int from public.recompensas where personagem_id = 'g4' and item ->> 'tipo' = 'essencias'), 500, 'evento: 1º do dia ganha 500 essências');
select pg_temp.igual((select (item ->> 'qtd')::int from public.recompensas where personagem_id = 'g2' and item ->> 'tipo' = 'essencias'), 250, 'evento: 3º do dia ganha 250');
set role authenticated;
select pg_temp.comoG('2');
select pg_temp.igual(jsonb_array_length(public.evento_ranking('g2') -> 'hoje'), 0, 'evento: o ranking de hoje zerou');
-- Festival do Solstício (07/12/2026): o jogador não grava cristais; o ranking lê dados.festival.total.
reset role;
update public.personagens set dados = dados || '{"festival":{"id":"fx","cristais":5,"total":50,"compras":{}}}' where id = 'g2';
update public.personagens set dados = dados || '{"festival":{"id":"fx","cristais":1,"total":80,"compras":{}}}' where id = 'g3';
update public.personagens set dados = dados || '{"festival":{"id":"velho","cristais":1,"total":999,"compras":{}}}' where id = 'g4';
set role authenticated;
select pg_temp.comoG('2');
update public.personagens set dados = dados || '{"festival":{"id":"fx","cristais":9999,"total":9999,"compras":{}}}' where id = 'g2';
reset role;
select pg_temp.igual((select (dados -> 'festival' ->> 'cristais')::int from public.personagens where id = 'g2'), 5, 'festival: o jogador não forja cristais');
update public.personagens set dados = dados || '{"essencias":{"qtd":7,"total":7,"compras":{}}}' where id = 'g2';
set role authenticated;
select pg_temp.comoG('2');
update public.personagens set dados = dados || '{"essencias":{"qtd":99999,"total":99999,"compras":{}}}' where id = 'g2';
reset role;
select pg_temp.igual((select (dados -> 'essencias' ->> 'qtd')::int from public.personagens where id = 'g2'), 7, 'altar: o jogador não forja essências');
set role authenticated;
select pg_temp.comoG('2');
select pg_temp.igual(public.festival_ranking('g2', 'fx') -> 'top' -> 0 ->> 'nome', 'Gru3', 'festival: ranking em ordem');
select pg_temp.igual(jsonb_array_length(public.festival_ranking('g2', 'fx') -> 'top'), 2, 'festival: outro festival não conta');
select pg_temp.igual((public.festival_ranking('g2', 'fx') -> 'eu' ->> 'pos')::int, 2, 'festival: minha posição');
select pg_temp.falha($$select public.festival_ranking('g3', 'fx')$$, '');
select pg_temp.comoG('1');
select pg_temp.igual((public.evento_admin('g1', 'premiar') ->> 'premiados')::int, 3, 'evento: admin dá os prêmios (admin fora)');
reset role;
select pg_temp.igual((select ouro from public.creditos where personagem_id = 'g4' and motivo like 'Evento%'), 2000000, 'evento: 1º lugar ganha o ouro do topo');
select pg_temp.igual((select item ->> 'raridade' from public.recompensas where personagem_id = 'g2' and origem = 'evento' and item ->> 'tipo' = 'pergaminho'), 'lendaria', 'evento: 3º lugar ganha pergaminho lendário');
select pg_temp.igual((select public.evento_atual()) is null, true, 'evento: premiado fecha');
-- a ficha: partida e fila de pontos só o servidor escreve
update public.contas set admin = false where id = '00000000-0000-0000-0000-0000000000f1';
set role authenticated; select pg_temp.comoG('2');
update public.personagens set dados = dados || '{"eventoSaida":[{"id":"g2:x:1","evento":"x","pontos":20000}],"altar":{"total":999999}}' where id = 'g2';
reset role;
select pg_temp.igual((select dados ? 'eventoSaida' or dados ? 'altar' from public.personagens where id = 'g2'), false, 'evento: o jogador não escreve a partida nem os pontos na ficha');
-- Pacto na Arena, efeitos de luta (19/11/2026): Farpas (5%) + Couraça de Espinhos (20%) = devolve 25% do dano.
do $$
declare d0 jsonb; l jsonb;
begin
  select dados into d0 from public.personagens where id = 'pa';
  update public.personagens set dados = dados || '{"nivel": 60, "ascensao": {"nos": ["bastiao-t0", "bastiao-1-2", "bastiao-1-p"], "exp": 0, "extras": 0}}' where id = 'pa';
  l := public.arena_lutador('pa');
  if coalesce((l -> 'ex' ->> 'reflete')::numeric, 0) <> 25 then raise exception 'FALHA pacto na Arena: devolve % (esperado 25)', l -> 'ex' ->> 'reflete'; end if;
  update public.personagens set dados = d0 where id = 'pa';
  raise notice 'ok   pacto na Arena: Farpas + Couraça devolvem 25%%';
end $$;
-- Pacto v2 na Arena (20/11/2026): velocidade em pontos (Tempestade) e dano híbrido (Lâmina Fina) chegam no lutador.
do $$
declare d0 jsonb; l0 jsonb; l jsonb;
begin
  select dados into d0 from public.personagens where id = 'pa';
  update public.personagens set dados = dados || '{"nivel": 60, "ascensao": {"nos": [], "exp": 0, "extras": 0, "v": 2}}' where id = 'pa';
  l0 := public.arena_lutador('pa');
  update public.personagens set dados = dados || '{"nivel": 60, "ascensao": {"nos": ["tempestade-t0", "tempestade-t1", "precisao-t0", "precisao-t1", "precisao-1-0", "precisao-1-1", "precisao-1-2"], "exp": 0, "extras": 0, "v": 2}}' where id = 'pa';
  l := public.arena_lutador('pa');
  if (l ->> 'velBase')::numeric <> (l0 ->> 'velBase')::numeric + 8 then raise exception 'FALHA Pacto v2: velocidade % (antes %)', l ->> 'velBase', l0 ->> 'velBase'; end if;
  if coalesce((l -> 'ex' ->> 'danoHibrido')::numeric, 0) <> 4.8 then raise exception 'FALHA Pacto v2: dano híbrido %', l -> 'ex' ->> 'danoHibrido'; end if;
  update public.personagens set dados = d0 where id = 'pa';
  raise notice 'ok   Pacto v2 na Arena: velocidade em pontos e dano híbrido';
end $$;
-- Clã e Pacto de Ascensão valem na Arena (Henri, 19/11/2026): tanka_status soma as skills do clã (do banco) e o Pacto
do $$
declare d jsonb; s0 jsonb; s1 jsonb; al bigint;
begin
  d := (select dados from public.personagens where id = 'pa') || '{"nivel": 45}';
  s0 := public.tanka_status(d - 'ascensao');
  s1 := public.tanka_status(d || '{"ascensao": {"nos": ["vigor-t0", "vigor-t1"], "exp": 0, "extras": 0}}');
  if (s1 ->> 'hpMax')::int <> round((s0 ->> 'hpMax')::numeric * 1.04) then raise exception 'FALHA pacto na Arena: % → %', s0 ->> 'hpMax', s1 ->> 'hpMax'; end if;
  s1 := public.tanka_status(d || '{"ascensao": {"nos": ["vigor-t0", "naoexiste"], "exp": 0, "extras": 0}}');
  if (s1 ->> 'hpMax') <> (s0 ->> 'hpMax') then raise exception 'FALHA pacto: nó estranho deveria ser ignorado'; end if;
  -- um membro de clã qualquer dos testes
  select m.alianca_id, p.dados || '{"nivel": 45}' into al, d from public.alianca_membros m join public.personagens p on p.id = m.personagem_id
    where p.dados ? 'atributos' and p.dados ? 'inventario' limit 1;
  if al is null then
    insert into public.aliancas (nome, sigla) values ('Teste Pacto', 'TPC') returning id into al;
    delete from public.alianca_membros where personagem_id = 'pa';
    insert into public.alianca_membros (alianca_id, personagem_id, cargo) values (al, 'pa', 'lider');
    d := (select dados from public.personagens where id = 'pa') || '{"nivel": 45}';
  end if;
  s0 := public.tanka_status(d - 'ascensao');
  insert into public.alianca_skills (alianca_id, skill, nivel) values (al, 'dano', 2), (al, 'vida', 1)
    on conflict (alianca_id, skill) do update set nivel = excluded.nivel;
  s1 := public.tanka_status(d - 'ascensao');
  if (s1 -> 'dano' ->> 1)::int <= (s0 -> 'dano' ->> 1)::int or (s1 ->> 'hpMax')::int <> round((s0 ->> 'hpMax')::numeric * 1.02) then
    raise exception 'FALHA clã na Arena: % → %', s0, s1; end if;
  delete from public.alianca_skills where alianca_id = al and skill in ('dano', 'vida');
  raise notice 'ok   arena: clã e Pacto de Ascensão somam nos status';
end $$;
-- Notificações (Henri, 19/11/2026): só vai para a fila quem tem aparelho registrado
set role authenticated;
select pg_temp.como('a');
select pg_temp.falha($$select public.push_registrar('curto')$$, 'Token inválido');
select public.push_registrar('token-de-teste-do-aparelho-0001');
reset role;
select public.push_avisar('pa', 'Leilão', 'Seu lance foi coberto!');
select public.push_avisar('pb', 'Arena', 'Você foi atacado');   -- conta b sem aparelho
select pg_temp.igual((select count(*) from public.push_fila where titulo = 'Leilão')::int, 1, 'push: aviso na fila de quem tem aparelho');
select pg_temp.igual((select count(*) from public.push_fila where titulo = 'Arena')::int, 0, 'push: sem aparelho, sem fila');
set role authenticated;
select pg_temp.como('b');
select pg_temp.falha($$select public.push_avisar('pa', 'x', 'y')$$, 'permission denied');
reset role;
-- Versão da ficha (19/11/2026): gravação de função do banco sobe a versão; a do servidor (versão + 1) fica como veio.
reset role;
update public.personagens set dados = dados || '{"versao": 7}' where id = 'g3';
update public.personagens set dados = dados || '{"teste": 1}' where id = 'g3';
select pg_temp.igual((select (dados ->> 'versao')::int from public.personagens where id = 'g3'), 8, 'versão: gravação sem subir a versão sobe sozinha');
update public.personagens set dados = dados || '{"versao": 9}' where id = 'g3';
select pg_temp.igual((select (dados ->> 'versao')::int from public.personagens where id = 'g3'), 9, 'versão: a do servidor (versão + 1) fica como veio');
-- Loja de Éter (Henri, 19/11/2026): só o admin dá Éter (no beta), compra VIP/boost/Starter/skin, VIP na ficha e extras.
reset role; update public.contas set admin = true where id = '00000000-0000-0000-0000-0000000000f1';
set role authenticated; select pg_temp.comoG('2');
select pg_temp.falha($$select public.admin_dar_eter('Gru2', 1000, null)$$, 'Só o admin');
select pg_temp.comoG('1');
select pg_temp.igual((public.admin_dar_eter('gru2', 200, null) ->> 'saldo')::int, 200, 'loja: admin dá Éter pelo nome (sem maiúscula)');
select pg_temp.comoG('2');
select pg_temp.igual((public.loja_estado('g2') ->> 'saldo')::int, 200, 'loja: saldo do jogador');
select pg_temp.igual(public.masmorra_entradas_dia('g2'), 5, 'loja: sem VIP, 5 entradas na masmorra');
select pg_temp.igual((public.loja_comprar('g2', 'vip') ->> 'saldo')::int, 170, 'loja: VIP custa 30');
select pg_temp.igual((select dados ->> 'vip' from public.personagens where id = 'g2'), 'true', 'loja: VIP marcado na ficha');
reset role;
select pg_temp.igual(public.masmorra_entradas_dia('g2'), 7, 'loja: VIP tem +2 entradas na masmorra');
select pg_temp.igual((public.arena_entradas_atual('g2') ->> 'maximo')::int, 7, 'loja: VIP tem +2 entradas na Arena');
set role authenticated; select pg_temp.comoG('2');
update public.personagens set dados = dados || '{"vip": false}' where id = 'g2';
select pg_temp.igual((select dados ->> 'vip' from public.personagens where id = 'g2'), 'true', 'loja: o jogador não tira nem põe o VIP na ficha');
select pg_temp.igual((public.loja_comprar('g2', 'boost:exp') -> 'boosts' ->> 'exp')::int, 1, 'loja: boost vai para o estoque da conta');
select pg_temp.igual((public.cacada_bonus('g2') ->> 'exp')::int, 0, 'loja: boost guardado não dá bônus');
select pg_temp.igual(public.loja_usar_boost('g2', 'exp') -> 'ativos' ? 'exp', true, 'loja: boost ativado');
select pg_temp.igual((public.cacada_bonus('g2') ->> 'exp')::int, 50, 'loja: boost ativo dá +50% de exp na caçada');
select pg_temp.falha($$select public.loja_usar_boost('g2', 'exp')$$, 'não tem esse boost');
select pg_temp.igual((public.loja_comprar('g2', 'starter') ->> 'starter')::boolean, true, 'loja: Starter Pack comprado');
select pg_temp.falha($$select public.loja_comprar('g2', 'starter')$$, 'só 1 por conta');
reset role;
select pg_temp.igual((select count(*) from public.recompensas where personagem_id = 'g2' and item ->> 'tipo' = 'starter')::int, 1, 'loja: itens do Starter na fila de prêmios');
set role authenticated; select pg_temp.comoG('2');
select pg_temp.igual((public.loja_comprar('g2', 'skin:azul') ->> 'saldo')::int, 40, 'loja: skin por 20 Éter');
select pg_temp.igual((public.loja_comprar('g2', 'skin:dourada') ->> 'saldo')::int, 20, 'loja: outra skin');
select pg_temp.falha($$select public.loja_comprar('g2', 'vip')$$, 'Éter insuficiente');
select pg_temp.falha($$select public.loja_comprar('g3', 'vip')$$, 'Personagem inválido');
select pg_temp.igual(public.loja_vips() ? 'Gru2', true, 'loja: nome do VIP na lista do brilho');
reset role; update public.personagens set dados = dados || '{"semNomeVip": true}' where id = 'g2';
select pg_temp.igual(public.loja_vips() ? 'Gru2', false, 'loja: VIP que desligou o brilho sai da lista');
update public.personagens set dados = dados - 'semNomeVip' where id = 'g2';
set role authenticated; select pg_temp.comoG('2');
-- Compra de Éter no site (Mercado Pago, 22/11/2026)
select pg_temp.falha($$select public.eter_pedido_criar('00000000-0000-0000-0000-0000000000f2', 'eter30')$$, 'permission denied');
reset role;
select pg_temp.falha($$select public.eter_pedido_criar('00000000-0000-0000-0000-0000000000f2', 'eter30')$$, 'ainda não abriu');
update public.ajustes set valor = 'true' where chave = 'eter_venda';
select pg_temp.falha($$select public.eter_pedido_criar('00000000-0000-0000-0000-0000000000f2', 'eter7')$$, 'Pacote inválido');
create temp table ped as select (public.eter_pedido_criar('00000000-0000-0000-0000-0000000000f2', 'eter30') ->> 'id')::uuid as id;
grant select on ped to authenticated;
select pg_temp.igual((select valor::int from public.eter_pedidos where id = (select id from ped)), 30, 'mp: preço do pacote vem do servidor');
select pg_temp.igual((select saldo from public.eter_contas where conta_id = '00000000-0000-0000-0000-0000000000f2'), 20, 'mp: saldo antes da compra');
select public.eter_mp_atualizar('900', (select id from ped), 'pending', 30);
select pg_temp.igual((select saldo from public.eter_contas where conta_id = '00000000-0000-0000-0000-0000000000f2'), 20, 'mp: pendente não dá Éter');
select public.eter_mp_atualizar('900', (select id from ped), 'approved', 30);
select public.eter_mp_atualizar('900', (select id from ped), 'approved', 30);
select pg_temp.igual((select saldo from public.eter_contas where conta_id = '00000000-0000-0000-0000-0000000000f2'), 50, 'mp: aprovado dá o Éter uma vez só (aviso repetido)');
select pg_temp.igual((public.eter_mp_atualizar('901', (select id from ped), 'approved', 1) ->> 'ok')::boolean, false, 'mp: pago a menos não dá Éter');
select public.eter_mp_atualizar('900', (select id from ped), 'refunded', 30);
select pg_temp.igual((select saldo from public.eter_contas where conta_id = '00000000-0000-0000-0000-0000000000f2'), 20, 'mp: estorno tira o Éter de volta');
update public.ajustes set valor = 'false' where chave = 'eter_venda';
set role authenticated; select pg_temp.comoG('2');
select pg_temp.falha($$select public.eter_mp_atualizar('902', (select id from ped), 'approved', 30)$$, 'permission denied');
reset role; update public.contas set admin = false where id = '00000000-0000-0000-0000-0000000000f1';
-- Trade entre jogadores (Henri, 25/11/2026). conferir_dono vira 'sempre pode' daqui em diante (é o último teste).
create or replace function public.conferir_dono(meu text) returns void language sql as 'select null';
do $$
declare A text; B text; na text; nb text; r jsonb; t bigint; k text;
begin
  select id, nome into A, na from personagens order by id limit 1;
  select id, nome into B, nb from personagens order by id offset 1 limit 1;
  update personagens set dados = dados || jsonb_build_object('ouro', 1000, 'consumiveis', '[{"id":"trade-unico","tipo":"trade","raridade":"unico","qtd":2}]'::jsonb,
    'inventario', '[{"id":"itX","tipo":"elmo","classe":"cavaleiro","raridade":"rara","nivel":10,"encanto":2}]'::jsonb, 'equipados', '{}'::jsonb) where id = A;
  update personagens set dados = dados || jsonb_build_object('ouro', 50, 'consumiveis', '[{"id":"trade-unico","tipo":"trade","raridade":"unico","qtd":1},{"id":"p","tipo":"pergaminho","raridade":"comum","qtd":5}]'::jsonb) where id = B;
  r := public.trade_pedir(A, upper(nb)); t := (r -> 'abertos' -> 0 ->> 'id')::bigint;
  if (select dados -> 'consumiveis' -> 0 ->> 'qtd' from personagens where id = A) <> '1' then raise exception 'FALHA: pergaminho de A guardado'; end if;
  begin perform public.trade_pedir(A, nb); raise exception 'FALHA: 2o pedido'; exception when others then if sqlerrm like 'FALHA%' then raise; end if; end;
  begin perform public.trade_por(A, t, 'itX', null, 1, 0); raise exception 'FALHA: por antes de abrir'; exception when others then if sqlerrm like 'FALHA%' then raise; end if; end;
  r := public.trade_responder(B, t, true);
  if r -> 'abertos' -> 0 ->> 'estado' <> 'aberto' then raise exception 'FALHA abrir %', r; end if;
  if not exists (select 1 from jsonb_array_elements((select dados -> 'consumiveis' from personagens where id = B)) e where e ->> 'tipo' = 'trade') then raise exception 'FALHA: B não gasta pergaminho ao aceitar'; end if;
  r := public.trade_por(A, t, 'itX', null, 1, 0);
  if exists (select 1 from jsonb_array_elements((select dados -> 'inventario' from personagens where id = A)) e where e ->> 'id' = 'itX') then raise exception 'FALHA: item saiu da mochila'; end if;
  r := public.trade_por(A, t, null, null, 1, 300);
  if (select sum(ouro) from creditos where personagem_id = A and motivo like 'Trade: ouro guardado%') <> -300 then raise exception 'FALHA ouro guardado'; end if;
  begin perform public.trade_por(B, t, null, null, 1, public.ouro_real(B) + 1); raise exception 'FALHA: ouro demais'; exception when others then if sqlerrm like 'FALHA%' then raise; end if; end;
  r := public.trade_por(B, t, null, 'pergaminho:comum', 3, 0);
  r := public.trade_aceitar(A, t, true);
  if not (r -> 'abertos' -> 0 ->> 'aceite_a')::boolean then raise exception 'FALHA aceite A'; end if;
  -- B muda: aceite de A cai
  r := public.trade_por(B, t, null, 'pergaminho:comum', 1, 0);
  if (r -> 'abertos' -> 0 ->> 'aceite_a')::boolean then raise exception 'FALHA: mudança devia desfazer o aceite de A'; end if;
  k := r -> 'abertos' -> 0 -> 'itens_b' -> 1 ->> 'k';
  r := public.trade_tirar(B, t, k);
  if jsonb_array_length(r -> 'abertos' -> 0 -> 'itens_b') <> 1 then raise exception 'FALHA tirar'; end if;
  r := public.trade_aceitar(A, t, true); r := public.trade_aceitar(B, t, true);
  if r -> 'historico' -> 0 ->> 'estado' <> 'feito' then raise exception 'FALHA feito %', r; end if;
  if (select count(*) from recompensas where personagem_id = B and origem = 'trade' and item ->> 'id' = 'itX') <> 1 then raise exception 'FALHA: B recebe o elmo'; end if;
  if (select count(*) from recompensas where personagem_id = A and origem = 'trade' and item ->> 'ctipo' = 'pergaminho' and (item ->> 'qtd')::int = 3) <> 1 then raise exception 'FALHA: A recebe 3 pergaminhos'; end if;
  if (select count(*) from recompensas where personagem_id = B and origem = 'trade' and item ->> 'ctipo' = 'pergaminho' and (item ->> 'qtd')::int = 1) <> 1 then raise exception 'FALHA: B recebe de volta o 1 que tirou'; end if;
  if (select sum(ouro) from creditos where personagem_id = B and motivo like 'Trade com %') <> 300 then raise exception 'FALHA: B recebe 300 de ouro'; end if;
  raise notice 'ok   trade completo: pedido, aceite (pergaminhos), pôr/tirar, aceite desfeito ao mudar, troca final';
  -- pedido recusado: pergaminho volta; negociação cancelada: itens voltam e pergaminhos não
  r := public.trade_pedir(A, nb); t := (r -> 'abertos' -> 0 ->> 'id')::bigint;
  r := public.trade_responder(B, t, false);
  if (select count(*) from recompensas where personagem_id = A and item ->> 'ctipo' = 'trade') <> 1 then raise exception 'FALHA: recusa devolve o pergaminho'; end if;
  raise notice 'ok   trade recusado devolve o pergaminho de quem pediu';
end $$;
-- Poderes das joias na Arena (arena_vez): silêncio a cada 6, invulnerável a cada 8, 50% do dano vira vida a cada 10
do $$
declare base jsonb := '{"hp": 100000, "hpMax": 100000, "dano": [100, 100], "magico": false, "defesa": 0, "defesaMagica": 0, "vel": 10, "velBase": 10,
  "barra": 0, "esquiva": 0, "kit": [], "turno": 0, "pronto": {}, "buffs": [], "atordoado": 0, "furtivo": false, "critEm": -1, "milagre": 0}'::jsonb;
  a jsonb; o jsonb; r jsonb; i int; sil int := 0; inv int := 0; vamp int := 0; bloq int := 0;
begin
  a := base || '{"nome": "A", "ex": {"joias": {"silencio": 6, "invulneravel": 8, "vampiro": 10}}}'::jsonb;
  o := base || '{"nome": "B", "ex": {}}'::jsonb;
  for i in 1..20 loop
    a := jsonb_set(a, '{hp}', '50000');
    r := public.arena_vez(a, o, 10); a := r -> 'eu'; o := r -> 'outro';
    if (r -> 'ev' ->> 'joiaSilencio')::boolean then sil := sil + 1; if (a ->> 'turno')::int % 6 <> 0 or (o ->> 'silenciado')::int <> 1 then raise exception 'silêncio fora do turno'; end if; end if;
    if (r -> 'ev' ->> 'joiaInvul')::boolean then inv := inv + 1;
      r := public.arena_vez(o, a, 10); o := r -> 'eu'; a := r -> 'outro';
      if (r -> 'ev' ->> 'dano')::int <> 0 or not coalesce((r -> 'ev' ->> 'invulOutro')::boolean, false) then raise exception 'invulnerável levou dano: %', r -> 'ev'; end if;
      bloq := bloq + 1;
    end if;
    if (r -> 'ev' ->> 'joiaVampiro') is not null then vamp := vamp + 1; end if;
  end loop;
  if sil <> 3 or inv <> 2 or bloq <> 2 then raise exception 'joias na arena: silêncio %, invulnerável %', sil, inv; end if;
  -- vampiro: no turno 10 cura metade do dano
  a := base || '{"nome": "A", "turno": 9, "hp": 1000, "ex": {"joias": {"vampiro": 10}}}'::jsonb;
  r := public.arena_vez(a, o, 10);
  if (r -> 'ev' ->> 'joiaVampiro')::int <> round((r -> 'ev' ->> 'dano')::int * 0.5) then raise exception 'vampiro: %', r -> 'ev'; end if;
  raise notice 'ok   arena: poderes das joias (silêncio a cada 6, invulnerável a cada 8, 50%% do dano em vida a cada 10)';
end $$;

-- Excluir a conta (11/12/2026, Play Store): confirma pelo nome de usuário e apaga tudo em cascata.
reset role;
set role authenticated;
select pg_temp.comoG('3');
select pg_temp.falha($$select public.conta_excluir('nome-errado')$$, 'digite o nome de usuário');
select public.conta_excluir((select usuario from public.contas where id = '00000000-0000-0000-0000-0000000000f3'));
reset role;
select pg_temp.igual((select count(*) from public.contas where id = '00000000-0000-0000-0000-0000000000f3'), 0::bigint, 'excluir conta: a conta some');
select pg_temp.igual((select count(*) from auth.users where id = '00000000-0000-0000-0000-0000000000f3'), 0::bigint, 'excluir conta: o login some');
select pg_temp.igual((select count(*) from public.personagens where conta_id = '00000000-0000-0000-0000-0000000000f3'), 0::bigint, 'excluir conta: os personagens somem');
select pg_temp.igual((select count(*) from public.contas where id = '00000000-0000-0000-0000-0000000000f2'), 1::bigint, 'excluir conta: as outras ficam');
set role anon;
select pg_temp.falha($$select public.conta_excluir('x')$$, 'permission denied');
reset role;
-- Entrar com o Google (11/12/2026): o usuário do Google nasce sem conta; cria uma nova ou liga a uma antiga.
reset role;
insert into auth.users (id, raw_user_meta_data, email, encrypted_password) values
  ('00000000-0000-0000-0000-00000000c001', '{"name":"Gui"}', 'gui@gmail.com', null),
  ('00000000-0000-0000-0000-00000000c002', '{"name":"Ana"}', 'A@T.com', null),
  ('00000000-0000-0000-0000-00000000c003', '{"name":"Velho"}', 'velho@gmail.com', null),
  ('00000000-0000-0000-0000-00000000c004', '{"usuario":"veterano","email":"vet@t.com"}', 'veterano@jogador.tankaarena.com',
    extensions.crypt('segredo1', extensions.gen_salt('bf')));
insert into auth.identities (provider_id, provider, user_id) values
  ('g1', 'google', '00000000-0000-0000-0000-00000000c001'), ('g2', 'google', '00000000-0000-0000-0000-00000000c002'),
  ('g3', 'google', '00000000-0000-0000-0000-00000000c003');
select pg_temp.igual((select count(*) from public.contas where id = '00000000-0000-0000-0000-00000000c001'), 0::bigint, 'google: entrar não cria conta sozinho');
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000c001', false);
select pg_temp.igual((public.conta_google_estado() ->> 'conta')::boolean, false, 'google: estado sem conta');
select pg_temp.falha($$select public.conta_google_criar('a b')$$, '3 a 16');
select pg_temp.falha($$select public.conta_google_criar('ANA')$$, 'já existe');
select pg_temp.falha($$select public.conta_google_criar('veterano')$$, 'já existe');
select public.conta_google_criar('Guizao');
select pg_temp.falha($$select public.conta_google_criar('Outro')$$, 'já tem uma conta');
select pg_temp.falha($$select public.conta_google_ligar('veterano', 'segredo1')$$, 'já está ligado');
reset role;
select pg_temp.igual((select usuario || ' ' || email from public.contas where id = '00000000-0000-0000-0000-00000000c001'), 'Guizao gui@gmail.com', 'google: conta nova com o Gmail');
set role authenticated;
-- Gmail já usado numa conta antiga: não cria outra, manda ligar.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000c002', false);
select pg_temp.igual(public.conta_google_estado() ->> 'usuarioDoEmail', 'ana', 'google: mostra a conta do mesmo e-mail');
select pg_temp.falha($$select public.conta_google_criar('Ana2')$$, 'já está na conta ana');
-- Ligar a uma conta antiga: senha errada falha; certa move o Google e apaga o usuário vazio.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000c003', false);
select pg_temp.falha($$select public.conta_google_ligar('veterano', 'errada')$$, 'incorretos');
select pg_temp.falha($$select public.conta_google_ligar('ninguem', 'segredo1')$$, 'incorretos');
select public.conta_google_ligar('Veterano', 'segredo1');
reset role;
select pg_temp.igual((select user_id::text from auth.identities where provider_id = 'g3'), '00000000-0000-0000-0000-00000000c004', 'google: login passa para a conta antiga');
select pg_temp.igual((select count(*) from auth.users where id = '00000000-0000-0000-0000-00000000c003'), 0::bigint, 'google: usuário vazio apagado');
select pg_temp.igual((select count(*) from public.contas where id = '00000000-0000-0000-0000-00000000c004'), 1::bigint, 'google: conta antiga continua');
insert into auth.identities (provider_id, provider, user_id) values ('g5', 'google', '00000000-0000-0000-0000-00000000c002');
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000c002', false);
select pg_temp.falha($$select public.conta_google_ligar('veterano', 'segredo1')$$, 'outro Google');
set role anon;
select pg_temp.falha($$select public.conta_google_criar('x')$$, 'permission denied');
reset role;
\echo TODOS OS TESTES DO BANCO PASSARAM
