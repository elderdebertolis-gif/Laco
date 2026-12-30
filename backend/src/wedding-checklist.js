export const CHECKLIST_PERIODS = [
  { key: '10-12', label: 'De 10 a 12 meses', monthsBefore: 10 },
  { key: '7-9', label: 'De 7 a 9 meses', monthsBefore: 7 },
  { key: '4-6', label: 'De 4 a 6 meses', monthsBefore: 4 },
  { key: '2-3', label: 'De 2 a 3 meses', monthsBefore: 2 },
  { key: 'last-month', label: 'Último mês', daysBefore: 30 },
  { key: '2-weeks', label: '2 Semanas', daysBefore: 14 },
  { key: 'last-week', label: 'Última semana', daysBefore: 7 },
  { key: 'last-day', label: 'Último dia', daysBefore: 1 },
  { key: 'after', label: 'Depois do casamento', daysAfter: 1 },
];
export const CHECKLIST_VERSION = 4;
export const INVITE_PARTNER_TASK_TITLE = 'Convidar seu amor para o site';

const taskRows = `
10-12|Planejamento|1|Convidar seu amor para o site
10-12|Planejamento|0|Vamos começar a organizar o casamento?
10-12|Planejamento|0|Criar um espaço compartilhado para contratos, contatos e decisões
10-12|Planejamento|1|Escolher a data e o formato do casamento 🗓️
10-12|Planejamento|0|Decidir se vocês vão organizar tudo ou contratar assessoria
10-12|Planejamento|0|Fazer a primeira lista de convidados 💌
10-12|Planejamento|0|Compartilhar a agenda com quem vai ajudar no planejamento
10-12|Planejamento|0|Contar a novidade para familiares e amigos próximos 📣
10-12|Orçamento|1|Definir o orçamento e como os custos serão divididos 💰
10-12|Cerimônia|1|Escolher o tipo de cerimônia e o local 🏰
10-12|Cerimônia|1|Confirmar o dia e o horário do evento
10-12|Cerimônia|0|Pesquisar e contratar celebrante ou responsável pela cerimônia
10-12|Recepção|0|Comparar orçamentos e espaços para a recepção 🍾
10-12|Recepção|1|Reservar o espaço para a recepção 🍽️
10-12|Recepção|1|Escolher e reservar buffet ou serviço de catering 🍢
10-12|Convidados|0|Planejar a distribuição das mesas dos convidados
10-12|Fotografia e vídeo|0|Pesquisar fotógrafos e videomakers 📷
10-12|Música|0|Pesquisar música para a cerimônia 🎻
10-12|Música|0|Comparar bandas e DJs para a festa 💿
10-12|Recepção|0|Pensar em atividades e atrações para a festa 🎉
10-12|Fotografia e vídeo|1|Contratar o fotógrafo ou videomaker 📷
10-12|Música|1|Contratar a música da cerimônia e da festa 💃
10-12|Convites|0|Preparar um aviso da data para quem precisa se planejar
10-12|Lua de mel|0|Pesquisar destinos para a lua de mel 🏖️
7-9|Trajes e acessórios|0|Pesquisar opções de traje para o casamento
7-9|Planejamento|0|Avisar no trabalho sobre a data e a viagem 📣
7-9|Trâmites de casamento|1|Verificar documentos e iniciar os trâmites do casamento civil
7-9|Trâmites de casamento|1|Consultar os procedimentos para uma cerimônia religiosa
7-9|Flores e decoração|0|Pesquisar floristas e decoração 🌸
7-9|Detalhes do casamento|0|Decidir quais itens vocês gostariam de fazer ou personalizar
7-9|Flores e decoração|0|Pesquisar estilos de buquê 💐
7-9|Alianças|1|Pesquisar e escolher as alianças 💍
7-9|Trajes e acessórios|0|Visitar lojas e experimentar opções de traje
7-9|Trajes e acessórios|0|Decidir se vai alugar ou comprar o traje
7-9|Planejamento|0|Revisar o planejamento, as prioridades e os custos
7-9|Trajes e acessórios|1|Encomendar ou reservar os trajes
7-9|Trajes e acessórios|0|Agendar provas e ajustes dos trajes
7-9|Lua de mel|0|Escolher como organizar a lua de mel ✈️
7-9|Convites|0|Enviar o aviso da data aos convidados
4-6|Convites|0|Pesquisar modelos e orçamentos de convites 💌
4-6|Cerimônia|1|Escolher padrinhos, testemunhas e participantes da cerimônia
4-6|Flores e decoração|1|Contratar florista e decoração 🌼
4-6|Lista de presentes|0|Decidir se haverá chá ou lista de presentes 🎁
4-6|Lua de mel|1|Reservar a lua de mel ✈️
4-6|Lua de mel|0|Verificar documentos e preparativos da viagem
4-6|Convites|1|Encomendar os convites
4-6|Convidados|0|Revisar a lista de convidados e os endereços
4-6|Transporte|0|Definir o transporte do casal no dia 🚘
4-6|Beleza e saúde|0|Pesquisar referências de cabelo e maquiagem
4-6|Trâmites de casamento|1|Escolher o regime de bens e esclarecer dúvidas no cartório
4-6|Convites|1|Enviar os convites oficiais 📫
4-6|Trajes e acessórios|0|Pesquisar opções de traje para o noivo 🤵
4-6|Planejamento|0|Planejar uma celebração ou encontro pré-casamento, se desejarem
4-6|Planejamento|0|Escolher presentes de agradecimento para pessoas especiais
4-6|Trajes e acessórios|1|Encomendar ou reservar o traje do noivo 🤵
4-6|Trajes e acessórios|0|Escolher sapatos e acessórios do traje
4-6|Convidados|0|Definir como compartilhar informações úteis com os convidados
4-6|Recepção|0|Escolher o menu do buffet ou catering 🍽️
4-6|Recepção|0|Escolher o bolo de casamento 🍰
2-3|Trajes e acessórios|1|Escolher os acessórios dos trajes
2-3|Trajes e acessórios|0|Escolher os sapatos
2-3|Trajes e acessórios|0|Escolher roupa íntima e itens pessoais
2-3|Trajes e acessórios|0|Decidir sobre véu, grinalda ou outros acessórios
2-3|Alianças|1|Encomendar as alianças e decidir a gravação
2-3|Cerimônia|0|Escolher leituras, votos e textos da cerimônia 📖
2-3|Flores e decoração|0|Definir detalhes da decoração e atrações da festa
2-3|Detalhes do casamento|0|Pesquisar lembrancinhas
2-3|Transporte|1|Reservar o transporte do casal 🚘
2-3|Planejamento|0|Reservar hospedagem para a noite do casamento, se necessário
2-3|Beleza e saúde|1|Escolher profissionais de cabelo e maquiagem 💄
2-3|Trajes e acessórios|0|Definir os trajes de crianças e participantes da cerimônia
2-3|Detalhes do casamento|1|Encomendar as lembrancinhas
2-3|Convidados|0|Escolher presentes para convidados especiais
2-3|Beleza e saúde|0|Fazer provas de cabelo e maquiagem 💄
2-3|Beleza e saúde|0|Agendar cuidados pessoais antes do casamento
2-3|Recepção|0|Revisar o menu e as opções alimentares
2-3|Planejamento|0|Organizar uma despedida, se desejarem 🎉
2-3|Cerimônia|0|Fechar o roteiro da cerimônia com a assessoria 📔
2-3|Cerimônia|0|Orientar quem participará da cerimônia
2-3|Flores e decoração|1|Encomendar o buquê 💐
2-3|Alianças|0|Confirmar a retirada e quem ficará responsável pelas alianças
2-3|Música|0|Fechar a trilha sonora e planejar a primeira dança 🎶
last-month|Convidados|1|Fechar a lista de convidados
last-month|Recepção|0|Revisar a organização das mesas
last-month|Recepção|0|Enviar a disposição das mesas ao espaço da recepção
last-month|Convidados|0|Enviar aos convidados os últimos detalhes de horário e local
last-month|Trajes e acessórios|0|Fazer a prova final dos trajes
last-month|Trajes e acessórios|0|Conferir ajustes e acessórios do traje do noivo
last-month|Fotografia e vídeo|0|Criar um álbum compartilhado para fotos do casamento
last-month|Lua de mel|0|Conferir reservas e documentos da lua de mel 🛫
2-weeks|Beleza e saúde|0|Agendar corte de cabelo 💇
2-weeks|Beleza e saúde|0|Fazer os últimos cuidados pessoais 💅
last-week|Trajes e acessórios|0|Retirar e conferir os trajes
last-week|Convidados|0|Revisar confirmações e informar alterações ao buffet
last-week|Planejamento|1|Confirmar pagamentos, horários e contatos dos fornecedores
last-week|Lua de mel|0|Preparar as malas e um kit de emergência
last-week|Fotografia e vídeo|0|Compartilhar com os convidados como enviar fotos
last-day|Flores e decoração|1|Retirar ou receber o buquê 💐
last-day|Planejamento|0|Separar um tempo para descansar e aproveitar 💆
after|Fotografia e vídeo|0|Reunir e salvar as fotos e vídeos do casamento
after|Fornecedores|0|Registrar observações sobre os fornecedores contratados
after|Fotografia e vídeo|0|Selecionar fotos para guardar e compartilhar
after|Convidados|0|Agradecer aos convidados pela presença ✍️
`;

const essentialTitles = new Set([
    INVITE_PARTNER_TASK_TITLE,
    'Reservar o espaço para a recepção 🍽️',
    'Escolher e reservar buffet ou serviço de catering 🍢',
    'Contratar o fotógrafo ou videomaker 📷',
    'Contratar a música da cerimônia e da festa 💃',
    'Verificar documentos e iniciar os trâmites do casamento civil',
    'Consultar os procedimentos para uma cerimônia religiosa',
    'Encomendar ou reservar os trajes',
    'Contratar florista e decoração 🌼',
    'Reservar a lua de mel ✈️',
    'Encomendar os convites',
    'Encomendar ou reservar o traje do noivo 🤵',
    'Escolher os acessórios dos trajes',
    'Encomendar as alianças e decidir a gravação',
    'Reservar o transporte do casal 🚘',
    'Escolher profissionais de cabelo e maquiagem 💄',
    'Encomendar as lembrancinhas',
  'Encomendar o buquê 💐',
]);

export const DEFAULT_WEDDING_TASKS = taskRows.trim().split('\n').map((row, index) => {
  const [phase, category, _essential, title] = row.split('|');
  const period = CHECKLIST_PERIODS.find(item => item.key === phase);
  const providerMatch = [
    [/assessoria|cerimonialista|organizar tudo/i,'Assessoria e cerimonialista'],
    [/celebrante|juiz de paz/i,'Celebrante'],
    [/espaço|\blocal\b/i,'Espaço da cerimônia ou recepção'],
    [/buffet|catering|menu|bolo de casamento/i,'Buffet, bolo e doces'],
    [/fotógrafo|videomaker|álbum|fotografia|fotos e vídeos/i,'Fotografia e vídeo'],
    [/música|banda|dj|trilha sonora/i,'Música'],
    [/florista|buquê|decoração/i,'Flores e decoração'],
    [/convites|aviso da data/i,'Convites'],
    [/lua de mel/i,'Lua de mel'],
    [/traje|vestido|roupa íntima|sapatos|acessórios dos trajes/i,'Trajes e acessórios'],
    [/alianças/i,'Alianças'],
    [/transporte|carro do casal/i,'Transporte'],
    [/cabelo|maquiagem|barbeiro|estética|cuidados pessoais/i,'Beleza e saúde'],
    [/lembrancinhas/i,'Lembrancinhas'],
    [/hospedagem/i,'Hospedagem'],
  ].find(([pattern]) => pattern.test(title));
  return { title, category, essential: essentialTitles.has(title), phase, timelineGroup: period.label, position: index + 1, providerCategory: providerMatch?.[1] || null, actionKey: title===INVITE_PARTNER_TASK_TITLE?'invite-partner':null };
});

export function checklistDueDate(eventDate, phase) {
  if (!eventDate) return null;
  const [year, month, day] = String(eventDate).slice(0, 10).split('-').map(Number);
  const target = new Date(Date.UTC(year, month - 1, day));
  const period = CHECKLIST_PERIODS.find(item => item.key === phase);
  if (!period) return null;
  if (period.monthsBefore) {
    const index = year * 12 + month - 1 - period.monthsBefore;
    const targetYear = Math.floor(index / 12);
    const targetMonth = ((index % 12) + 12) % 12;
    const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
    target.setUTCFullYear(targetYear, targetMonth, Math.min(day, lastDay));
  } else {
    target.setUTCDate(target.getUTCDate() - (period.daysBefore || 0) + (period.daysAfter || 0));
  }
  return target.toISOString().slice(0, 10);
}
