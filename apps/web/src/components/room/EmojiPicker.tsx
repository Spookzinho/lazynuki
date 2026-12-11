import { useMemo, useState, type FC, type FormEvent } from 'react';
import { Search, X } from 'lucide-react';

interface EmojiCategory {
  id: string;
  label: string;
  icon: string;
  items: Array<{ emoji: string; keywords: string }>;
}

const EMOJI_CATEGORIES: EmojiCategory[] = [
  {
    id: 'faces',
    label: 'Rostos',
    icon: '😀',
    items: [
      { emoji: '😀', keywords: 'feliz sorriso happy smile' },
      { emoji: '😃', keywords: 'alegre sorriso grin' },
      { emoji: '😄', keywords: 'feliz riso smile' },
      { emoji: '😁', keywords: 'dentes sorriso' },
      { emoji: '😆', keywords: 'riso gargalhada haha' },
      { emoji: '😅', keywords: 'suor nervoso alivio' },
      { emoji: '🤣', keywords: 'rindo muito kkkk rofl' },
      { emoji: '😂', keywords: 'chorando de rir kkkk lol' },
      { emoji: '🙂', keywords: 'sorriso leve ok' },
      { emoji: '🙃', keywords: 'invertido ironia' },
      { emoji: '😉', keywords: 'piscada wink' },
      { emoji: '😊', keywords: 'fofo corado blush cute' },
      { emoji: '😇', keywords: 'anjo inocente' },
      { emoji: '🥰', keywords: 'apaixonado amor coracoes love' },
      { emoji: '😍', keywords: 'olhos coracao amor love' },
      { emoji: '🤩', keywords: 'estrela incrivel wow' },
      { emoji: '😘', keywords: 'beijo kiss amor' },
      { emoji: '😗', keywords: 'beijinho' },
      { emoji: '😋', keywords: 'delicia fome yum' },
      { emoji: '😛', keywords: 'lingua brincando' },
      { emoji: '😜', keywords: 'lingua piscando louco' },
      { emoji: '🤪', keywords: 'maluco doido' },
      { emoji: '🤨', keywords: 'desconfiado hmm' },
      { emoji: '🧐', keywords: 'monoculo analisando' },
      { emoji: '🤓', keywords: 'nerd oculos geek' },
      { emoji: '😎', keywords: 'oculos escuro maneiro cool' },
      { emoji: '🥳', keywords: 'festa parabens party' },
      { emoji: '😏', keywords: 'safado smirk' },
      { emoji: '😒', keywords: 'tedio chato' },
      { emoji: '😞', keywords: 'triste sad' },
      { emoji: '😔', keywords: 'pensativo triste' },
      { emoji: '😟', keywords: 'preocupado' },
      { emoji: '😕', keywords: 'confuso' },
      { emoji: '🥺', keywords: 'fofo pidao olhinhos please' },
      { emoji: '🥹', keywords: 'emocionado lagrima fofo' },
      { emoji: '😢', keywords: 'chorando triste cry' },
      { emoji: '😭', keywords: 'chorando muito lagrimas' },
      { emoji: '😤', keywords: 'bravo bufando' },
      { emoji: '😠', keywords: 'raiva bravo angry' },
      { emoji: '😡', keywords: 'furioso raiva' },
      { emoji: '🤯', keywords: 'mente explodindo mindblown' },
      { emoji: '😳', keywords: 'envergonhado corado' },
      { emoji: '🥵', keywords: 'calor quente' },
      { emoji: '🥶', keywords: 'frio congelando' },
      { emoji: '😱', keywords: 'susto medo choque' },
      { emoji: '😨', keywords: 'medo assustado' },
      { emoji: '😰', keywords: 'ansioso suor' },
      { emoji: '🤗', keywords: 'abraco hug' },
      { emoji: '🤔', keywords: 'pensando hmm think' },
      { emoji: '🫣', keywords: 'espiando vergonha' },
      { emoji: '🤭', keywords: 'ops risinho' },
      { emoji: '🤫', keywords: 'silencio segredo shh' },
      { emoji: '🫠', keywords: 'derretendo cansado' },
      { emoji: '😶‍🌫️', keywords: 'nuvem sumindo' },
      { emoji: '😐', keywords: 'neutro poker' },
      { emoji: '😑', keywords: 'sem paciencia' },
      { emoji: '🙄', keywords: 'revirando olhos' },
      { emoji: '😬', keywords: 'tenso eita' },
      { emoji: '😴', keywords: 'dormindo sono zzz sleep' },
      { emoji: '😪', keywords: 'sono cansado sleepy' },
      { emoji: '🥱', keywords: 'bocejo sono preguica lazy' },
      { emoji: '😵‍💫', keywords: 'tonto confuso' },
      { emoji: '🤒', keywords: 'doente febre' },
      { emoji: '🤧', keywords: 'espirro gripe' },
      { emoji: '🤢', keywords: 'enjoo nojo' },
      { emoji: '🤡', keywords: 'palhaco clown' },
      { emoji: '👻', keywords: 'fantasma ghost boo' },
      { emoji: '💀', keywords: 'caveira morto skull' },
      { emoji: '👽', keywords: 'alien et' },
      { emoji: '🤖', keywords: 'robo bot' },
      { emoji: '😈', keywords: 'diabinho travesso' },
    ],
  },
  {
    id: 'love',
    label: 'Amor & Gestos',
    icon: '💜',
    items: [
      { emoji: '💜', keywords: 'coracao roxo lilas amor love purple' },
      { emoji: '🩷', keywords: 'coracao rosa pastel amor pink' },
      { emoji: '❤️', keywords: 'coracao vermelho amor love red' },
      { emoji: '❤️‍🔥', keywords: 'coracao fogo paixao' },
      { emoji: '🧡', keywords: 'coracao laranja' },
      { emoji: '💛', keywords: 'coracao amarelo' },
      { emoji: '💚', keywords: 'coracao verde' },
      { emoji: '🩵', keywords: 'coracao azul claro' },
      { emoji: '💙', keywords: 'coracao azul' },
      { emoji: '🖤', keywords: 'coracao preto' },
      { emoji: '🤍', keywords: 'coracao branco' },
      { emoji: '💖', keywords: 'coracao brilhante' },
      { emoji: '💗', keywords: 'coracao crescendo' },
      { emoji: '💓', keywords: 'coracao batendo' },
      { emoji: '💞', keywords: 'coracoes girando' },
      { emoji: '💕', keywords: 'dois coracoes' },
      { emoji: '💘', keywords: 'flecha cupido' },
      { emoji: '💔', keywords: 'coracao partido' },
      { emoji: '💋', keywords: 'beijo batom' },
      { emoji: '🫶', keywords: 'coracao maos amor' },
      { emoji: '👍', keywords: 'joinha ok bom like' },
      { emoji: '👎', keywords: 'negativo dislike' },
      { emoji: '👏', keywords: 'palmas parabens clap' },
      { emoji: '🙌', keywords: 'comemorando oba' },
      { emoji: '🤝', keywords: 'aperto de mao fechado' },
      { emoji: '🙏', keywords: 'por favor obrigado amem' },
      { emoji: '✌️', keywords: 'paz vitoria peace' },
      { emoji: '🤞', keywords: 'dedos cruzados sorte' },
      { emoji: '🤟', keywords: 'te amo rock' },
      { emoji: '🤘', keywords: 'rock metal' },
      { emoji: '👌', keywords: 'perfeito ok' },
      { emoji: '🫡', keywords: 'continencia sim senhor' },
      { emoji: '👋', keywords: 'oi tchau aceno' },
      { emoji: '💪', keywords: 'forca forte treino' },
      { emoji: '🫂', keywords: 'abraco carinho' },
      { emoji: '👀', keywords: 'olhos olhando espiando' },
      { emoji: '🧠', keywords: 'cerebro ideia inteligente' },
    ],
  },
  {
    id: 'animals',
    label: 'Bichos & Noite',
    icon: '🦝',
    items: [
      { emoji: '🦝', keywords: 'guaxinim raccoon nuki' },
      { emoji: '🐱', keywords: 'gato gatinho cat' },
      { emoji: '🐈‍⬛', keywords: 'gato preto' },
      { emoji: '🐶', keywords: 'cachorro dog' },
      { emoji: '🦊', keywords: 'raposa fox' },
      { emoji: '🦉', keywords: 'coruja noite owl' },
      { emoji: '🐸', keywords: 'sapo frog' },
      { emoji: '🐻', keywords: 'urso bear' },
      { emoji: '🐼', keywords: 'panda' },
      { emoji: '🐨', keywords: 'coala preguica' },
      { emoji: '🦥', keywords: 'preguica lazy sloth' },
      { emoji: '🐰', keywords: 'coelho bunny' },
      { emoji: '🐹', keywords: 'hamster fofo' },
      { emoji: '🦆', keywords: 'pato duck' },
      { emoji: '🐧', keywords: 'pinguim' },
      { emoji: '🦋', keywords: 'borboleta' },
      { emoji: '🐝', keywords: 'abelha' },
      { emoji: '🐙', keywords: 'polvo' },
      { emoji: '🦈', keywords: 'tubarao' },
      { emoji: '🐉', keywords: 'dragao fantasia' },
      { emoji: '🦄', keywords: 'unicornio magia' },
      { emoji: '🌙', keywords: 'lua noite moon' },
      { emoji: '🌕', keywords: 'lua cheia' },
      { emoji: '⭐', keywords: 'estrela star' },
      { emoji: '🌟', keywords: 'estrela brilhando' },
      { emoji: '✨', keywords: 'brilho magia sparkle' },
      { emoji: '☁️', keywords: 'nuvem' },
      { emoji: '🌧️', keywords: 'chuva lofi' },
      { emoji: '⚡', keywords: 'raio energia' },
      { emoji: '🔥', keywords: 'fogo fogueira fire' },
      { emoji: '🌈', keywords: 'arco iris' },
      { emoji: '🌸', keywords: 'flor sakura cerejeira' },
      { emoji: '🍄', keywords: 'cogumelo floresta' },
      { emoji: '🌲', keywords: 'arvore pinheiro floresta' },
      { emoji: '🌿', keywords: 'folha natureza' },
      { emoji: '🌊', keywords: 'agua lago mar onda' },
    ],
  },
  {
    id: 'food',
    label: 'Café & Comida',
    icon: '☕',
    items: [
      { emoji: '☕', keywords: 'cafe coffee quentinho' },
      { emoji: '🧋', keywords: 'cha boba bubble tea' },
      { emoji: '🍵', keywords: 'cha verde matcha' },
      { emoji: '🥤', keywords: 'copo refri suco' },
      { emoji: '🧃', keywords: 'suco caixinha' },
      { emoji: '🍺', keywords: 'cerveja' },
      { emoji: '🍷', keywords: 'vinho' },
      { emoji: '🍕', keywords: 'pizza' },
      { emoji: '🍔', keywords: 'hamburguer lanche' },
      { emoji: '🍟', keywords: 'batata frita' },
      { emoji: '🌭', keywords: 'cachorro quente' },
      { emoji: '🍿', keywords: 'pipoca filme cinema' },
      { emoji: '🍣', keywords: 'sushi japones' },
      { emoji: '🍜', keywords: 'lamen miojo macarrao' },
      { emoji: '🍰', keywords: 'bolo doce sobremesa' },
      { emoji: '🎂', keywords: 'bolo aniversario' },
      { emoji: '🍪', keywords: 'biscoito cookie' },
      { emoji: '🍩', keywords: 'rosquinha donut' },
      { emoji: '🍫', keywords: 'chocolate' },
      { emoji: '🍦', keywords: 'sorvete' },
      { emoji: '🍓', keywords: 'morango' },
      { emoji: '🍇', keywords: 'uva roxo' },
      { emoji: '🍉', keywords: 'melancia' },
      { emoji: '🥑', keywords: 'abacate' },
    ],
  },
  {
    id: 'games',
    label: 'Jogos & Magia',
    icon: '🎮',
    items: [
      { emoji: '🎮', keywords: 'controle jogo game' },
      { emoji: '🕹️', keywords: 'arcade retro pixel' },
      { emoji: '👾', keywords: 'pixel alien retro game' },
      { emoji: '🎲', keywords: 'dado rpg' },
      { emoji: '🧙', keywords: 'mago feiticeiro wizard' },
      { emoji: '🪄', keywords: 'varinha magia' },
      { emoji: '🔮', keywords: 'bola cristal magia roxo' },
      { emoji: '🧪', keywords: 'pocao alquimia' },
      { emoji: '⚔️', keywords: 'espada batalha rpg' },
      { emoji: '🛡️', keywords: 'escudo defesa' },
      { emoji: '🏆', keywords: 'trofeu vitoria ganhou' },
      { emoji: '🥇', keywords: 'medalha primeiro ouro' },
      { emoji: '🎯', keywords: 'alvo acerto' },
      { emoji: '🎧', keywords: 'fone headset musica call' },
      { emoji: '🎤', keywords: 'microfone cantar voz' },
      { emoji: '🎬', keywords: 'filme cinema assistir' },
      { emoji: '📺', keywords: 'tv tela stream' },
      { emoji: '💻', keywords: 'notebook pc codigo' },
      { emoji: '🖥️', keywords: 'monitor tela computador' },
      { emoji: '🎵', keywords: 'musica nota' },
      { emoji: '🎶', keywords: 'musicas notas' },
      { emoji: '🎸', keywords: 'guitarra' },
      { emoji: '🎨', keywords: 'arte pintura desenho' },
      { emoji: '📚', keywords: 'livros estudo' },
      { emoji: '🚀', keywords: 'foguete lancamento' },
      { emoji: '🏕️', keywords: 'acampamento barraca floresta' },
    ],
  },
  {
    id: 'symbols',
    label: 'Símbolos',
    icon: '💯',
    items: [
      { emoji: '💯', keywords: 'cem perfeito 100' },
      { emoji: '✅', keywords: 'ok certo check' },
      { emoji: '❌', keywords: 'erro nao x' },
      { emoji: '❓', keywords: 'pergunta duvida' },
      { emoji: '❗', keywords: 'atencao alerta' },
      { emoji: '‼️', keywords: 'urgente exclamacao' },
      { emoji: '💤', keywords: 'sono dormir zzz' },
      { emoji: '💥', keywords: 'explosao boom' },
      { emoji: '💫', keywords: 'estrela tonto brilho' },
      { emoji: '💬', keywords: 'chat balao conversa' },
      { emoji: '🔔', keywords: 'sino notificacao' },
      { emoji: '📌', keywords: 'fixar pin' },
      { emoji: '🎉', keywords: 'festa confete parabens' },
      { emoji: '🎊', keywords: 'celebracao' },
      { emoji: '🎁', keywords: 'presente' },
      { emoji: '👑', keywords: 'coroa rei rainha' },
      { emoji: '💎', keywords: 'diamante joia' },
      { emoji: '🕯️', keywords: 'vela noite' },
      { emoji: '⏳', keywords: 'tempo esperando ampulheta' },
      { emoji: '➕', keywords: 'mais adicionar' },
    ],
  },
];

interface EmojiPickerProps {
  onSelect: (emoji: string) => void;
  onClose: () => void;
  title?: string;
}

export const EmojiPicker: FC<EmojiPickerProps> = ({
  onSelect,
  onClose,
  title = 'Escolher emoji',
}) => {
  const [activeTab, setActiveTab] = useState<string>(EMOJI_CATEGORIES[0]!.id);
  const [query, setQuery] = useState('');
  const [customEmoji, setCustomEmoji] = useState('');

  const allItems = useMemo(
    () => EMOJI_CATEGORIES.flatMap((cat) => cat.items),
    [],
  );

  const visibleItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q) {
      return allItems.filter(
        (item) => item.emoji.includes(q) || item.keywords.toLowerCase().includes(q),
      );
    }
    return EMOJI_CATEGORIES.find((c) => c.id === activeTab)?.items ?? [];
  }, [activeTab, query, allItems]);

  const handleCustomSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = customEmoji.trim();
    if (!trimmed) return;
    // Extract the first grapheme cluster if Intl.Segmenter is supported, otherwise trim safely
    let chosen = trimmed;
    if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
      const seg = new Intl.Segmenter('pt-BR', { granularity: 'grapheme' });
      const first = [...seg.segment(trimmed)][0]?.segment;
      if (first) chosen = first;
    }
    onSelect(chosen.slice(0, 24));
    setCustomEmoji('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0814]/65 p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="pixel-box flex max-h-[82dvh] w-full max-w-sm flex-col bg-[#1B152F] p-3.5"
      >
        {/* Header */}
        <div className="mb-2.5 flex items-center justify-between border-b-2 border-[#352A57] pb-2">
          <span className="font-pixel text-[11px] tracking-wide text-[#DDD1FF]">{title}</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar seletor de emojis"
            className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-[4px] text-[#CDC2E8] hover:bg-[#2C234B] hover:text-[#F7F3FF]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Search */}
        <div className="pixel-input mb-2.5 flex items-center gap-2 px-2.5 py-1.5">
          <Search className="h-4 w-4 shrink-0 text-[#A694CF]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar (ex: amor, cafe, sono, gato...)"
            className="min-h-[30px] w-full bg-transparent text-xs text-[#F7F3FF] placeholder:text-[#8E7DB5] focus:outline-none"
          />
        </div>

        {/* Category Tabs */}
        {!query.trim() && (
          <div className="mb-2.5 grid grid-cols-6 gap-1 rounded-[4px] border-2 border-[#352A57] bg-[#141022] p-1">
            {EMOJI_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveTab(cat.id)}
                title={cat.label}
                aria-label={cat.label}
                className={`flex min-h-[36px] items-center justify-center rounded-[3px] text-base transition ${
                  activeTab === cat.id
                    ? 'border border-[#7D68BA] bg-[#362A5E]'
                    : 'opacity-75 hover:bg-[#241C40] hover:opacity-100'
                }`}
              >
                {cat.icon}
              </button>
            ))}
          </div>
        )}

        {/* Emoji Grid */}
        <div className="grid max-h-60 grid-cols-7 gap-1 overflow-y-auto pr-1 sm:grid-cols-8">
          {visibleItems.length === 0 ? (
            <p className="col-span-full py-6 text-center text-xs text-[#A694CF]">
              Nenhum emoji encontrado — você pode digitar ou colar qualquer um abaixo!
            </p>
          ) : (
            visibleItems.map((item) => (
              <button
                key={`${item.emoji}-${item.keywords}`}
                type="button"
                onClick={() => onSelect(item.emoji)}
                title={item.keywords.split(' ')[0]}
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-[4px] text-xl transition hover:bg-[#312654] active:scale-90"
              >
                {item.emoji}
              </button>
            ))
          )}
        </div>

        {/* Any OS/Tablet Unicode Emoji Input */}
        <form
          onSubmit={handleCustomSubmit}
          className="mt-3 flex items-center gap-2 border-t-2 border-[#352A57] pt-2.5"
        >
          <input
            type="text"
            value={customEmoji}
            onChange={(e) => setCustomEmoji(e.target.value)}
            placeholder="Ou cole/digite qualquer emoji (Win+.)"
            className="pixel-input min-h-[38px] min-w-0 flex-1 px-2.5 py-1 text-xs text-[#F7F3FF] placeholder:text-[#8E7DB5]"
          />
          <button
            type="submit"
            disabled={!customEmoji.trim()}
            className="pixel-btn-primary min-h-[38px] px-3 text-xs font-bold disabled:opacity-40"
          >
            Usar
          </button>
        </form>
      </div>
    </div>
  );
};
