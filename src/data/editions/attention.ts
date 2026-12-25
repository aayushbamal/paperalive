import type { InteractiveEdition } from "@/lib/schemas/edition";

export const ATTENTION_EDITION: InteractiveEdition = {
  schemaVersion: "2.0",
  id: "attention",
  arxivId: "1706.03762",
  meta: {
    title: "Attention Is All You Need",
    subtitle:
      "The fifteen-page paper that threw out recurrence, turned language into parallel matrix algebra, and built the backbone of modern AI.",
    authors:
      "Ashish Vaswani, Noam Shazeer, Niki Parmar, Jakob Uszkoreit, Llion Jones, Aidan N. Gomez, Łukasz Kaiser, Illia Polosukhin",
    venueOrYear: "NeurIPS 2017",
    domain: "cs_ml",
    domainLabel: "CS / ML · Deep Learning",
    pageCount: 15,
    abstractHook:
      "Before June 2017, reading a sentence with a neural network meant marching through it one word at a time. Vaswani and colleagues asked a blunt question: what if every word simply looked directly at every other word at once? The resulting Transformer beat every rival on translation while training in a fraction of the time.",
    keyContribution:
      "Replaces recurrent and convolutional layers entirely with stacked multi-head self-attention, achieving 28.4 BLEU on WMT'14 EN–DE and O(1) path length between any two tokens.",
    licenseNote: "Source paper: arXiv:1706.03762 (NONEXCLUSIVE-DISTRIB 1.0).",
  },
  glossary: [
    {
      term: "Attention",
      shortDef:
        "A learned weighted average where each token scores how relevant every other token is, then blends their information accordingly.",
      analogy:
        "Like highlighting only the words in a paragraph that help answer the specific question in your head.",
      page: 2,
    },
    {
      term: "Query / Key / Value",
      shortDef:
        "Three learned linear projections of each token: Query asks what it needs, Key advertises what it contains, and Value supplies the content to retrieve.",
      analogy:
        "Query is your search bar text, Key is a video title, and Value is the video itself.",
      page: 4,
    },
    {
      term: "Softmax",
      shortDef:
        "Turns a row of arbitrary real-valued scores into positive weights that sum to 1, amplifying larger scores exponentially.",
      analogy:
        "Like splitting a fixed spotlight budget of 100% across competing words on stage.",
      page: 4,
    },
    {
      term: "Residual Connection",
      shortDef:
        "Adds a sub-layer's input straight back to its output (x + Sublayer(x)) so gradients and original features pass through unimpeded.",
      analogy:
        "Editing a draft with track changes rather than retyping the entire page from memory.",
      page: 3,
    },
    {
      term: "Layer Normalization",
      shortDef:
        "Rescales the hidden vector of each individual token to zero mean and unit variance, independent of batch size.",
      analogy:
        "Re-leveling every instrument's volume knob inside each room so no voice drowns out the rest.",
      page: 3,
    },
    {
      term: "Multi-Head",
      shortDef:
        "Splits the model width into h smaller parallel attention subspaces so the network tracks syntax, coreference, and position simultaneously.",
      analogy:
        "Reading a contract with eight specialists at once—one watching dates, one watching pronouns, one watching definitions.",
      page: 5,
    },
    {
      term: "Positional Encoding",
      shortDef:
        "Sinusoidal vectors of different wavelengths added to token embeddings so a permutation-invariant Transformer knows word order.",
      analogy:
        "Giving every word a multi-hand timestamp—a fast seconds hand for neighbors, a slow hour hand for distance.",
      page: 6,
    },
    {
      term: "Masking",
      shortDef:
        "Replaces forbidden future-position logits with −∞ before softmax so the decoder cannot peek ahead during training.",
      analogy:
        "Sliding an index card over the next line of text while practicing reading aloud.",
      page: 4,
    },
    {
      term: "Teacher Forcing",
      shortDef:
        "Feeding the true shifted target tokens into the decoder during training so all output positions learn in parallel.",
      analogy:
        "Grading step four of a proof assuming steps one through three were written correctly.",
      page: 3,
    },
    {
      term: "BLEU",
      shortDef:
        "Bilingual Evaluation Understudy: measures n-gram overlap (with a brevity penalty) between model translations and human references.",
      analogy:
        "Counting matching phrases of 1–4 words between two translators, penalizing suspiciously short answers.",
      page: 8,
    },
  ],
  sections: [
    // ──────────────────────────────────────────────────────────────────────────
    // SECTION 0 · Abstract & Why This Paper Changed Everything
    // ──────────────────────────────────────────────────────────────────────────
    {
      id: "abstract",
      number: "0",
      title: "Why This Paper Changed Everything",
      kicker: "Abstract & Thesis",
      pageStart: 1,
      pageEnd: 1,
      summary:
        "By discarding recurrence entirely in favor of attention, the Transformer unlocked massive GPU parallelism and shorter information highways.",
      readMinutes: 2,
      blocks: [
        {
          id: "s0-prose",
          type: "prose",
          dropCap: true,
          page: 1,
          quote:
            "We propose a new simple network architecture, the Transformer, based solely on attention mechanisms, dispensing with recurrence and convolutions entirely.",
          depth: {
            intuition:
              "Imagine translating a novel while wearing blinders that only let you read one word per heartbeat, carrying everything you saw earlier in a tiny backpack of memory. That was the dominant design in 2017. Recurrent networks like LSTMs had to wait for word 1 before processing word 2, and by word 50 early details had blurred. This paper flipped the desk over: lay every word flat on a table, connect every word directly to every other word with adjustable rubber bands called attention, and read the whole sentence in a single glance.",
            standard:
              "For years, sequence transduction meant recurrent encoder–decoder networks (RNNs, LSTMs, GRUs) occasionally paired with an attention bridge so the decoder could peek back at encoder states. Recurrence carried a fatal systems flaw: hidden state h_t depends on h_{t-1}, blocking parallelization across tokens within each training example. Vaswani et al. eliminated both recurrence and convolutions, introducing the Transformer—an architecture built solely from attention, residual connections, layer normalization, and position-wise feed-forward layers. On WMT'14 English-to-German it jumped more than 2 BLEU points over previous ensembles while training on 8 P100 GPUs in just 3.5 days (12 hours for the base model).",
            deep:
              "The paper reframes sequence modeling as repeated set-to-set message passing augmented by explicit positional signals. Because every self-attention layer computes pairwise affinities across all n positions simultaneously via dense matrix multiplications (QKᵀ and AV), training throughput scales effortlessly with tensor-core hardware rather than serial depth O(n). Crucially, the inductive bias shifts from temporal locality (RNN Markov chains or fixed-width CNN kernels of size k) to global content-addressable routing with O(1) maximum path length between arbitrary tokens—reducing the optimization difficulty of long-range credit assignment while raising per-layer complexity from O(nd²) to O(n²d) once n > d.",
          },
          sidenote:
            "The playful title echoes the Beatles’ “All You Need Is Love”—originally proposed during late-night edits at Google Brain and Google Research. The paper now sits among the most-cited works in computer science.",
        },
        {
          id: "s0-predict",
          type: "predict_check",
          prompt:
            "Before reading further: what was the single biggest practical obstacle that dropping recurrence removed?",
          page: 1,
          options: [
            {
              id: "vocab",
              label: "It eliminated the need for a vocabulary or word embeddings.",
              isBest: false,
              feedback:
                "Transformers still embed every token into a vector of width d_model (512 in the base model) and project back to vocabulary logits at the output.",
            },
            {
              id: "parallel",
              label: "It broke the sequential step-by-step dependency, unlocking full parallel training across a sentence.",
              isBest: true,
              feedback:
                "Exactly. When h_t no longer waits for h_{t-1}, a GPU processes all tokens in a sequence inside one matrix multiply—making training orders of magnitude faster and enabling scale.",
            },
            {
              id: "zero-mem",
              label: "It reduced memory usage to zero regardless of sentence length.",
              isBest: false,
              feedback:
                "In fact, the opposite happens for very long sequences: storing pairwise attention weights costs O(n²) memory per head, which became the Transformer's defining future bottleneck.",
            },
          ],
        },
      ],
    },

    // ──────────────────────────────────────────────────────────────────────────
    // SECTION 1 · The Bottleneck: Sequential Loops vs. Parallel Attention
    // ──────────────────────────────────────────────────────────────────────────
    {
      id: "bottleneck",
      number: "1",
      title: "The Bottleneck: Sequential Loops vs. Parallel Attention",
      kicker: "Motivation",
      pageStart: 1,
      pageEnd: 2,
      summary:
        "RNNs pass signals down a long bucket brigade; self-attention lets any two tokens talk in one hop—and beats RNN FLOPs whenever sequences are shorter than model width.",
      readMinutes: 3,
      blocks: [
        {
          id: "s1-prose",
          type: "prose",
          heading: "The Bucket-Brigade Problem",
          page: 2,
          depth: {
            intuition:
              "Play a game of telephone across forty people standing in a line. By the time a pronoun hint from person 2 reaches person 39, someone has muffled it. Recurrent networks behave just like that line: every token must whisper into the next token's ear, one beat at a time. Convolutions shorten the line into a tree, like rumors jumping across clusters. Self-attention tears down the line completely and puts all forty people around a circular table where anyone can look straight into anyone else's eyes.",
            standard:
              "Two forces determine whether a sequence layer handles long dependencies well: sequential operations (which cap parallelism during training) and maximum path length between any two positions (which controls how easily gradients flow backward from loss to distant evidence). In an RNN, both scale linearly as O(n). Convolutional models like ByteNet and ConvS2S parallelize within each layer, yet their receptive field only grows step-by-step, leaving path length O(log_k n) for dilated kernels or O(n/k) for contiguous ones. Self-attention drives both sequential operations and path length down to O(1).",
            deep:
              "Formally, consider mapping X = (x₁,…,xₙ) ∈ ℝ^{n×d} to Z ∈ ℝ^{n×d}. A recurrent transition h_t = f(W_h h_{t-1} + W_x x_t) incurs O(nd²) multiply-adds per sequence and sequential depth n, with Jacobian products ∏_{s=t}^{t'} (∂h_s / ∂h_{s-1}) decaying or exploding exponentially in |t'−t|. Self-attention computes Z = softmax(QKᵀ/√d)V using O(n²d) ops and constant serial depth: the Jacobian ∂z_i/∂x_j contains a direct first-order term proportional to the attention weight A_{ij} regardless of |i−j|. Notice the exact crossover point: (n²d)/(nd²) = n/d. In machine translation where n ≈ 30–100 and d = 512, attention is strictly cheaper in both total FLOPs and wall-clock latency.",
          },
          sidenote:
            "Section 2 explicitly credits Extended Neural GPU, ByteNet, and ConvS2S for pioneering non-recurrent sequence models—and notes their remaining flaw: path length grows with token distance.",
        },
        {
          id: "s1-scrub",
          type: "scrubbable_prose",
          title: "Explore the Crossover: Sequence Length vs. Model Width",
          page: 2,
          lead: "Drag sequence length (n) and model width (d) to watch when Self-Attention costs fewer total operations than a Recurrent layer—and notice its serial steps never budge from 1.",
          variables: [
            {
              id: "n",
              label: "Sequence length (n)",
              min: 16,
              max: 4096,
              step: 16,
              defaultValue: 128,
              unit: "tok",
            },
            {
              id: "d",
              label: "Model width (d)",
              min: 64,
              max: 2048,
              step: 64,
              defaultValue: 512,
              unit: "dim",
            },
          ],
          outputs: [
            {
              id: "rnn_steps",
              label: "RNN sequential steps",
              expr: "n",
              format: "int",
            },
            {
              id: "attn_steps",
              label: "Self-Attn sequential steps",
              expr: "1",
              format: "int",
              highlight: true,
            },
            {
              id: "attn_ops",
              label: "Self-Attn FLOPs (n²d)",
              expr: "n ^ 2 * d",
              format: "compact",
            },
            {
              id: "rnn_ops",
              label: "Recurrent FLOPs (n·d²)",
              expr: "n * d ^ 2",
              format: "compact",
            },
            {
              id: "ratio",
              label: "Cost ratio (Attn / RNN)",
              expr: "(n ^ 2 * d) / (n * d ^ 2)",
              format: "fixed2",
              unit: "×",
              highlight: true,
            },
          ],
          insightTemplate:
            "At n = {{n}} tokens and width d = {{d}}, Self-Attention runs in {{attn_steps}} parallel step versus {{rnn_steps}} serial hops for an RNN, costing {{ratio}}× the arithmetic ({{attn_ops}} vs. {{rnn_ops}}). Below n = d, attention wins on BOTH speed and total compute.",
        },
        {
          id: "s1-diagram",
          type: "concept_diagram",
          title: "Recurrent Chain vs. Self-Attention Lane",
          subtitle:
            "Compare a four-token sentence traveling step-by-step (amber lane) against one-hop global attention (teal lane). Click any stage to inspect its failure mode.",
          page: 2,
          nodes: [
            {
              id: "sa-embed",
              label: "Tokens + Pos.",
              role: "Parallel Input",
              input: "n token IDs at once",
              transform: "Look up all n embeddings simultaneously and add positional waves.",
              output: "Matrix X ∈ ℝ^{n×d}",
              ifRemoved: "Without parallel batching along n, every downstream layer loses its speed advantage.",
              lane: "primary",
            },
            {
              id: "sa-score",
              label: "All-Pairs QKᵀ",
              role: "Direct Routing",
              input: "Queries Q and Keys K",
              transform: "Single matrix multiply scores every token pair (i, j) in one parallel kernel.",
              output: "Score grid n × n",
              ifRemoved: "Tokens lose direct 1-hop visibility into distant words and must pass messages across layers.",
              lane: "primary",
            },
            {
              id: "sa-mix",
              label: "Weighted Mix",
              role: "Constant Path",
              input: "Softmax weights × Values V",
              transform: "Each token gathers a customized blend of all other tokens in O(1) path length.",
              output: "Context matrix Z ∈ ℝ^{n×d}",
              ifRemoved: "Scores become static with no mechanism to selectively retrieve relevant context.",
              lane: "primary",
            },
            {
              id: "sa-out",
              label: "Next Layer",
              role: "Stackable Block",
              input: "Contextualized vectors Z",
              transform: "Feed all n vectors independently through the same MLP in parallel.",
              output: "Refined matrix ∈ ℝ^{n×d}",
              ifRemoved: "Attention stays purely linear in V, unable to compose nonlinear feature interactions.",
              lane: "primary",
            },
            {
              id: "rnn-1",
              label: "Step t = 1",
              role: "Recurrent Start",
              input: "x₁ and h₀",
              transform: "Compresses word 1 into fixed-size hidden vector h₁.",
              output: "State h₁ ∈ ℝ^d",
              ifRemoved: "No initial state exists to carry forward into later positions.",
              lane: "compare",
            },
            {
              id: "rnn-2",
              label: "Step t = 2",
              role: "Waits for t=1",
              input: "x₂ and h₁",
              transform: "Overwrites h₁ with word 2's update—GPU must wait until step 1 finishes.",
              output: "State h₂ ∈ ℝ^d",
              ifRemoved: "Sequential dependency breaks; token 2 cannot see token 1.",
              lane: "compare",
            },
            {
              id: "rnn-3",
              label: "Step t = 3",
              role: "Information Squeeze",
              input: "x₃ and h₂",
              transform: "Details from word 1 now compete for slots inside one fixed-width vector.",
              output: "State h₃ ∈ ℝ^d",
              ifRemoved: "Long-range context collapses even earlier inside the chain.",
              lane: "compare",
            },
            {
              id: "rnn-4",
              label: "Step t = n",
              role: "O(n) Path End",
              input: "xₙ and h_{n-1}",
              transform: "Gradients must backpropagate through n repeated matrix products to touch word 1.",
              output: "State hₙ ∈ ℝ^d",
              ifRemoved: "Early words vanish or explode in gradient magnitude on long inputs.",
              lane: "compare",
            },
          ],
        },
      ],
    },

    // ──────────────────────────────────────────────────────────────────────────
    // SECTION 2 · Architecture: The Encoder–Decoder Stack
    // ──────────────────────────────────────────────────────────────────────────
    {
      id: "architecture",
      number: "2",
      title: "Architecture: The Encoder–Decoder Stack",
      kicker: "Model Blueprint",
      pageStart: 2,
      pageEnd: 5,
      summary:
        "Six identical encoder layers build a deep contextual map of the input; six decoder layers read that map while masking future words to generate one target token at a time.",
      readMinutes: 4,
      blocks: [
        {
          id: "s2-prose",
          type: "prose",
          heading: "Two Identical Towers, One Crucial Bridge",
          page: 3,
          depth: {
            intuition:
              "Picture a simultaneous translator working with two linked teams. The Encoder team reads the entire source sentence together—six rounds of group discussion until every word understands its exact role. The Decoder team drafts the translation one word at a time, peeking back at the Encoder's annotated notes whenever it needs the next phrase. Because the Decoder trains on finished human translations all at once, a cardboard blinder (masking) stops it from peeking at words it hasn't written yet.",
            standard:
              "The base Transformer stacks N = 6 encoder layers and N = 6 decoder layers with hidden width d_model = 512. Every encoder layer contains two sub-layers: multi-head self-attention and a position-wise feed-forward network (FFN) that expands 512 → 2048 → 512 with a ReLU between two linear maps. Each decoder layer inserts a third sub-layer in between: encoder–decoder cross-attention, which takes Queries from the decoder and Keys/Values from the encoder's top output. Around every single sub-layer sits a residual connection followed by LayerNorm: LayerNorm(x + Sublayer(x)). Notice that token embeddings and the final pre-softmax linear layer share the exact same weight matrix (scaled by √d_model on input).",
            deep:
              "Mathematically, the paper uses Post-LN residual blocks: x^{l+1} = LayerNorm(x^l + Sublayer(x^l)). Because residual addition requires matching dimensions, every sub-layer and embedding outputs ℝ^{d_model}. The position-wise FFN is FFN(x) = max(0, xW₁ + b₁)W₂ + b₂, identical across positions yet separate across layers—equivalent to two 1×1 convolutions carrying 2 × d_model × d_ff = 2,097,152 parameters per layer (often acting as key–value associative memory). Decoder self-attention adds an upper-triangular causal mask M_{ij} = −∞ for j > i so the model preserves the autoregressive factorization P(y₁,…,yₘ | x) = ∏_t P(y_t | y_{<t}, x) while enabling parallel teacher-forced gradient computation.",
          },
          sidenote:
            "Original Figure 1 (p. 3) shows Post-LN. Later massive LLMs switched to Pre-LN—LayerNorm before the sub-layer—so gradients flow cleanly even past 100+ layers without delicate warmup.",
        },
        {
          id: "s2-diagram",
          type: "concept_diagram",
          title: "Anatomy of the Transformer (Figure 1)",
          subtitle:
            "Primary lane traces one Encoder layer (×6). Compare lane traces the Decoder layer (×6) and output head. Click each block to see what breaks if you delete it.",
          page: 3,
          nodes: [
            {
              id: "enc-emb",
              label: "Embed + PE",
              role: "Input Stage",
              input: "Source token IDs",
              transform: "Scale embeddings by √d_model (≈22.6) and add sinusoidal positional encodings.",
              output: "Vectors ∈ ℝ^{n×512}",
              ifRemoved: "Without PE the entire stack becomes bag-of-words: 'dog bit man' equals 'man bit dog'.",
              lane: "primary",
            },
            {
              id: "enc-mha",
              label: "Multi-Head Self-Attn",
              role: "Encoder Sub-layer 1",
              input: "Layer input X",
              transform: "8 parallel heads let every input word attend freely to all other input words.",
              output: "Mixed context ∈ ℝ^{n×512}",
              ifRemoved: "Words remain isolated; 'it' can never resolve back to 'animal'.",
              lane: "primary",
            },
            {
              id: "enc-ln",
              label: "Add & Norm",
              role: "Stability Wrapper",
              input: "x and Sublayer(x)",
              transform: "Computes LayerNorm(x + Dropout(Sublayer(x))) around every sub-layer.",
              output: "Unit-scale vectors ∈ ℝ^{n×512}",
              ifRemoved: "Deep stacks suffer exploding/vanishing activations and fail to train cleanly.",
              lane: "primary",
            },
            {
              id: "enc-ffn",
              label: "Feed-Forward (FFN)",
              role: "Encoder Sub-layer 2",
              input: "Normalized vector per token",
              transform: "Expands 512 → 2048 through ReLU, then compresses back 2048 → 512 independently.",
              output: "Enriched token state ∈ ℝ^{n×512}",
              ifRemoved: "A pure stack of attention maps lacks nonlinear per-token computation and loses major capacity.",
              lane: "primary",
            },
            {
              id: "dec-mask",
              label: "Masked Self-Attn",
              role: "Decoder Sub-layer 1",
              input: "Shifted target prefix",
              transform: "Masks future logits (j > i) to −∞ so target position t only reads positions ≤ t.",
              output: "Causal draft state ∈ ℝ^{m×512}",
              ifRemoved: "During training the decoder trivially copies the answer from position t+1 and learns nothing.",
              lane: "compare",
            },
            {
              id: "dec-cross",
              label: "Cross-Attention",
              role: "Decoder Sub-layer 2",
              input: "Q from decoder; K, V from encoder",
              transform: "Each target word queries the fully encoded source sentence to align translation phrases.",
              output: "Source-grounded state ∈ ℝ^{m×512}",
              ifRemoved: "The decoder becomes a blind language model completely disconnected from the source input.",
              lane: "compare",
            },
            {
              id: "dec-out",
              label: "Linear + Softmax",
              role: "Prediction Head",
              input: "Final decoder hidden state",
              transform: "Projects 512-dim vector to vocabulary size (~37K subwords) using tied embedding weights.",
              output: "Next-token distribution P(y_t)",
              ifRemoved: "No probability distribution over words can be sampled or trained via cross-entropy.",
              lane: "compare",
            },
          ],
        },
        {
          id: "s2-walk",
          type: "step_walkthrough",
          title: "Trace a Sentence End-to-End",
          subtitle:
            "Follow the classic coreference sentence through the full stack—the exact puzzle of knowing what 'it' refers to. (For the paper's own Appendix maps, see p. 13–15.)",
          page: 4,
          steps: [
            {
              id: "w1",
              tag: "Step 1 · Tokenize",
              title: "Split into subwords and assign IDs",
              explanation:
                "The sentence \"The animal didn't cross the street because it was too tired\" is broken into integer subword tokens (byte-pair encoding / WordPiece). Each token ID indexes one row of the shared embedding table.",
              exampleIO: "[\"The\", \"animal\", \"didn't\", \"cross\", ..., \"it\", \"was\", \"too\", \"tired\"] → 11 IDs",
              whyNeeded: "Subwords keep vocabulary finite (~37K for EN–DE) while still handling rare words and contractions cleanly.",
            },
            {
              id: "w2",
              tag: "Step 2 · Embed + PE",
              title: "Scale vectors and stamp positions",
              explanation:
                "Each ID becomes a 512-number vector multiplied by √512 ≈ 22.6 so word identity isn't drowned out when we add the sinusoidal positional encoding vector PE_pos (values in [−1, 1]).",
              latex: "x_{pos} = E[w_{pos}]\\sqrt{d_{\\text{model}}} + \\mathrm{PE}_{pos}",
              exampleIO: "\"it\" at pos 7 gets a different wave stamp than \"The\" at pos 0",
              whyNeeded: "Without positional waves, shuffling words yields the exact same attention outputs.",
            },
            {
              id: "w3",
              tag: "Step 3 · Project Q, K, V",
              title: "Mint three role-specific views per token",
              explanation:
                "Inside each attention head, learned matrices W_i^Q, W_i^K, W_i^V project every token into 64-dim Query, Key, and Value vectors. Token \"it\" asks \"which earlier noun fits 'was too tired'?\"; \"animal\" and \"street\" advertise their noun traits via their Keys.",
              latex: "Q_i = X W_i^Q,\\quad K_i = X W_i^K,\\quad V_i = X W_i^V",
              exampleIO: "ℝ^{11×512} × ℝ^{512×64} → ℝ^{11×64} (per head, ×8 heads)",
              whyNeeded: "Separating Q, K, and V lets a word look for properties different from what it offers to others.",
            },
            {
              id: "w4",
              tag: "Step 4 · Score & Softmax",
              title: "Resolve \"it\" → \"animal\" directly",
              explanation:
                "Dot products Q·Kᵀ compare every pair of tokens simultaneously, divide by √64 = 8 to keep variance ≈ 1, and pass through softmax. In a coreference head, the row for \"it\" concentrates high weight on \"animal\" and lower weight on \"street\"—jumping six words in one hop.",
              latex: "A_i = \\operatorname{softmax}\\!\\left(\\frac{Q_i K_i^\\top}{\\sqrt{64}}\\right)",
              exampleIO: "Row \"it\": animal 0.58, street 0.11, tired 0.19, others 0.12",
              whyNeeded: "One matrix multiply solves a long-range linguistic link that an RNN must ferry through six noisy updates.",
            },
            {
              id: "w5",
              tag: "Step 5 · Mix & Concat",
              title: "Blend Values across all 8 heads",
              explanation:
                "Each head multiplies its attention matrix by V, pulling living-noun semantics from \"animal\" straight into \"it\"'s representation. All 8 heads' 64-dim outputs concatenate back to 512 dims and pass through W^O, followed by Add & LayerNorm.",
              exampleIO: "8 × (ℝ^{11×64}) → concat ℝ^{11×512} → x + MHA(x) → LayerNorm",
              whyNeeded: "One head links \"it\"→\"animal\", another links \"tired\"→\"it\", and another tracks \"didn't\"→\"cross\".",
            },
            {
              id: "w6",
              tag: "Step 6 · FFN & Repeat ×6",
              title: "Think individually, then iterate",
              explanation:
                "Each token vector independently enters the 512 → 2048 → 512 ReLU MLP plus Add & LayerNorm, giving the network nonlinear capacity to digest what attention gathered. Repeating this block six times sharpens syntax, negation, and world knowledge.",
              latex: "\\operatorname{FFN}(x) = \\max(0, xW_1 + b_1)W_2 + b_2",
              exampleIO: "ℝ^{11×512} → ℝ^{11×2048} → ℝ^{11×512} (applied identically to each position)",
              whyNeeded: "Attention only routes and averages existing features; the FFN transforms and stores factual associations.",
            },
            {
              id: "w7",
              tag: "Step 7 · Decode",
              title: "Generate translation tokens autoregressively",
              explanation:
                "In translation, the decoder produces one target word at a time (e.g., German \"Das Tier überquerte die Straße nicht, weil es zu müde war\"). Masked self-attention reads prior German words; cross-attention queries the encoder's 11 finished vectors so \"es\" knows to adopt \"Tier\"'s neuter gender.",
              exampleIO: "P(\"es\" | \"...weil\", Enc(source)) peaks after reading \"animal\"",
              whyNeeded: "Bridges parallel understanding of the source sentence with strict left-to-right output generation.",
            },
          ],
        },
      ],
    },

    // ──────────────────────────────────────────────────────────────────────────
    // SECTION 3 · Scaled Dot-Product Attention
    // ──────────────────────────────────────────────────────────────────────────
    {
      id: "scaled-attention",
      number: "3",
      title: "Scaled Dot-Product Attention",
      kicker: "The Core Equation",
      pageStart: 4,
      pageEnd: 4,
      summary:
        "One compact equation powers the entire Transformer—and a single √d_k denominator prevents softmax from freezing gradients during training.",
      readMinutes: 4,
      blocks: [
        {
          id: "s3-prose",
          type: "prose",
          heading: "Why Divide by √d_k?",
          page: 4,
          depth: {
            intuition:
              "Suppose you match two profiles by multiplying their traits together and summing them up. If each profile has 3 traits, scores stay cozy between −3 and +3. If each profile has 512 traits, random sums swing wildly from −40 to +40. Feed +40 into softmax and it panics—giving 99.999% weight to whichever word got lucky and 0.000% to everyone else. When one word hogs the whole spotlight, the learning slope drops nearly to zero. Dividing by √d_k turns the volume back down to a civilized range before softmax decides.",
            standard:
              "Vaswani et al. chose dot-product attention over additive (Bahdanau) attention because dot products compile into blazing-fast matrix multiplications (GEMMs) on GPUs, even though both share the same theoretical FLOP count. The catch appears at large key dimensions d_k: dot-product attention degrades unless scaled by 1/√d_k. Assuming components of q and k are independent zero-mean random variables with unit variance, their inner product q·k = ∑_{i=1}^{d_k} q_i k_i has mean 0 and variance d_k. Dividing by √d_k restores unit variance, keeping softmax logits inside the sensitive regime where gradients remain healthy.",
            deep:
              "Check the exact variance derivation: for independent q_i, k_i with E[q_i] = E[k_i] = 0 and Var(q_i) = Var(k_i) = σ², each product satisfies E[q_i k_i] = 0 and Var(q_i k_i) = E[q_i²]E[k_i²] = σ⁴. By independence across the d_k coordinates, Var(q·k) = d_k σ⁴, so std(q·k) = σ²√d_k. Now recall the softmax Jacobian: ∂p_i/∂z_j = p_i(δ_{ij} − p_j). Whenever a logit spike drives one entry p_m → 1 and all others p_{j≠m} → 0, every entry of the Jacobian vanishes as O(p_m(1−p_m)) → 0, stalling backpropagation into W^Q and W^K. Rescaling Z = QKᵀ/√d_k fixes Var(z_{ij}) = σ⁴ independent of d_k.",
          },
          sidenote:
            "Additive attention uses a small 1-hidden-layer MLP to score (q, k) pairs—it avoids scaling trouble at large d_k, which is why older RNNs preferred it, until √d_k unlocked dot-product speed.",
        },
        {
          id: "s3-eq",
          type: "symbol_equation",
          label: "Equation 1 — Scaled Dot-Product Attention",
          latex:
            "\\operatorname{Attention}(Q,K,V) = \\operatorname{softmax}\\!\\left(\\frac{QK^\\top}{\\sqrt{d_k}}\\right)V",
          page: 4,
          summary:
            "Compute compatibility between every Query and Key, stabilize scale with √d_k, normalize each row into probabilities, then take a weighted sum of Values.",
          symbols: [
            {
              symbol: "Q",
              latex: "Q",
              name: "Query matrix",
              meaning: "Pack of \"what am I looking for?\" vectors—one row per token asking for context.",
              shapeOrUnit: "ℝ^{n × d_k}",
              whyItMatters: "Controls which information each token requests from the rest of the sentence.",
            },
            {
              symbol: "K",
              latex: "K",
              name: "Key matrix",
              meaning: "Pack of \"what do I represent?\" index vectors advertised by every token.",
              shapeOrUnit: "ℝ^{m × d_k}",
              whyItMatters: "Paired with Q via dot product to decide relevance scores before mixing content.",
            },
            {
              symbol: "V",
              latex: "V",
              name: "Value matrix",
              meaning: "Actual payload vectors blended together according to the softmax attention weights.",
              shapeOrUnit: "ℝ^{m × d_v}",
              whyItMatters: "Decoupling V from K lets tokens pass rich content that differs from their matching tag.",
            },
            {
              symbol: "d_k",
              latex: "d_k",
              name: "Key dimension",
              meaning: "Number of coordinates in each Query and Key vector (64 per head in base Transformer).",
              shapeOrUnit: "integer (e.g. 64)",
              whyItMatters: "Dot-product variance grows linearly with d_k, triggering saturation if uncompensated.",
            },
            {
              symbol: "√d_k",
              latex: "\\sqrt{d_k}",
              name: "Scaling factor",
              meaning: "Square root of key width (√64 = 8). Divides raw logits before exponentiation.",
              shapeOrUnit: "scalar > 0",
              whyItMatters: "Restores logit variance from d_k back down to 1 so softmax gradients never collapse.",
            },
            {
              symbol: "softmax",
              latex: "\\operatorname{softmax}",
              name: "Row-wise normalization",
              meaning: "Applies exp(z_j) / Σ_l exp(z_l) independently along each query row.",
              shapeOrUnit: "probabilities ∈ (0, 1), Σ row = 1",
              whyItMatters: "Turns unbounded similarity scores into a smooth, differentiable probability spotlight.",
            },
          ],
        },
        {
          id: "s3-scrub",
          type: "scrubbable_prose",
          title: "Live Proof: Variance Explodes from 1 to d_k",
          page: 4,
          lead: "Increase key dimension d_k and compare the unscaled softmax weight of a modest 1σ winner against a rival—before and after dividing by √d_k.",
          variables: [
            {
              id: "d_k",
              label: "Key dimension (d_k)",
              min: 1,
              max: 512,
              step: 1,
              defaultValue: 64,
              unit: "dim",
            },
            {
              id: "q_var",
              label: "Entry std. dev. (σ)",
              min: 0.5,
              max: 2.5,
              step: 0.1,
              defaultValue: 1.0,
            },
          ],
          outputs: [
            {
              id: "unscaled_var",
              label: "Unscaled Var(q·k)",
              expr: "d_k * q_var ^ 4",
              format: "fixed1",
            },
            {
              id: "unscaled_std",
              label: "Unscaled std(q·k)",
              expr: "sqrt(d_k) * q_var ^ 2",
              format: "fixed2",
            },
            {
              id: "scaled_var",
              label: "Scaled Var(q·k / √d_k)",
              expr: "(d_k * q_var ^ 4) / d_k",
              format: "fixed2",
              highlight: true,
            },
            {
              id: "unscaled_peak",
              label: "Unscaled 1σ winner share",
              expr: "1 / (1 + exp(-min(40, sqrt(d_k) * q_var ^ 2)))",
              format: "percent",
            },
            {
              id: "scaled_peak",
              label: "Scaled 1σ winner share",
              expr: "1 / (1 + exp(-q_var ^ 2))",
              format: "percent",
              highlight: true,
            },
          ],
          insightTemplate:
            "With d_k = {{d_k}} and entry σ = {{q_var}}, raw dot-product variance blows up to {{unscaled_var}} (std {{unscaled_std}}), pushing a modest 1σ edge to {{unscaled_peak}} certainty where softmax gradients nearly die. Dividing by √d_k brings variance right back to {{scaled_var}} and restores a lively {{scaled_peak}} probability split.",
        },
        {
          id: "s3-sim",
          type: "embedded_sim",
          title: "Feel Temperature Scaling on Real Words",
          prompt:
            "Slide temperature down to 0.25 to mimic forgetting √d_k—watch 'it' slam onto a single word. Restore 1.0 for balanced scaling, or push past 2.5 to see meaning wash out.",
          page: 4,
          parameters: [
            {
              id: "temperature",
              label: "Softmax scale (T ≈ √d_k / scale)",
              min: 0.2,
              max: 4.0,
              step: 0.05,
              defaultValue: 1.0,
              anchorIds: [],
              plainHelp:
                "Low T mimics huge unscaled dot products (winner-take-all); high T mimics over-dividing (flat uniform average).",
            },
          ],
          model: {
            kind: "matrix_heatmap",
            engine: "attention_softmax",
            tokens: ["The", "animal", "didn't", "cross", "street", "it", "was", "tired"],
            baseScores: [
              [2.2, 1.8, 0.2, 0.1, 0.4, 0.2, 0.1, 0.1],
              [0.9, 2.5, 0.6, 1.3, 0.5, 2.4, 0.6, 1.9],
              [0.2, 0.7, 2.4, 2.3, 0.4, 0.5, 0.6, 0.4],
              [0.1, 1.4, 1.9, 2.3, 2.6, 0.5, 0.3, 0.3],
              [0.5, 0.6, 0.4, 2.4, 2.5, 1.1, 0.2, 0.2],
              [0.2, 3.2, 0.4, 0.5, 1.5, 2.0, 1.3, 2.3],
              [0.1, 1.4, 0.7, 0.3, 0.3, 2.4, 2.1, 2.6],
              [0.1, 2.7, 0.5, 0.4, 0.2, 2.5, 1.7, 2.4],
            ],
            temperatureParam: "temperature",
            equationLabel: "softmax(QKᵀ / T)",
          },
          callout:
            "Notice how clicking the row 'it' at T = 1.0 preserves a nuanced bridge: strongest link to 'animal', while still hearing 'tired' and 'street'.",
        },
      ],
    },

    // ──────────────────────────────────────────────────────────────────────────
    // SECTION 4 · Multi-Head Attention (Parallel Subspaces)
    // ──────────────────────────────────────────────────────────────────────────
    {
      id: "multi-head",
      number: "4",
      title: "Multi-Head Attention: Parallel Subspaces",
      kicker: "Expressive Power",
      pageStart: 5,
      pageEnd: 5,
      summary:
        "Instead of running one big 512-dim attention average that blurs clues together, the Transformer splits the width into 8 smaller 64-dim specialists—at virtually zero extra compute.",
      readMinutes: 3,
      blocks: [
        {
          id: "s4-prose",
          type: "prose",
          heading: "Why Eight Narrow Lenses Beat One Wide Blur",
          page: 5,
          depth: {
            intuition:
              "Suppose you want to understand the word \"making\" inside the sentence \"making this process more difficult.\" One relationship links \"making\" to the phrase \"more difficult\"; another links it to its subject; a third checks nearby punctuation. If you only have a single attention spotlight, averaging those three jobs together yields a muddy spotlight that illuminates none of them sharply. Give the model eight independent spotlights—eight heads—and each one can lock cleanly onto its own grammatical job.",
            standard:
              "Single-head attention applies a single softmax distribution per query, forcing competing relationships to average inside one vector. Multi-head attention projects Q, K, and V linearly h = 8 distinct times into lower-dimensional subspaces (d_k = d_v = d_model / h = 64), executes scaled dot-product attention on each slice in parallel, concatenates the outputs back to 512 dims, and mixes them with a final output projection W^O. Crucially, because each head operates at 1/h the width, the total FLOPs and projection parameters remain nearly identical to one full-width head.",
            deep:
              "Write the parameter budget explicitly: for h heads with d_k = d_v = d_model / h, each head owns W_i^Q, W_i^K ∈ ℝ^{d_model × d_k} and W_i^V ∈ ℝ^{d_model × d_v}. Summing over i = 1…h yields h · 3 · d_model · (d_model/h) = 3d_model², plus W^O ∈ ℝ^{d_model × d_model} for 4d_model² total—strictly invariant to h! Likewise, attention matrix multiplication scales as h · O(n² d_k) = O(n² d_model), also invariant to h. What DOES grow with h? Softmax normalization and activation memory for the h distinct n × n attention maps (h · n² floats stored for backprop)—explaining Table 3's sweet spot at h = 8–16 before individual heads become too narrow (d_k = 16 at h = 32).",
          },
          sidenote:
            "Section 3.2.3 notes three distinct ways the Transformer uses Multi-Head Attention: encoder self-attention, masked decoder self-attention, and encoder–decoder cross-attention.",
        },
        {
          id: "s4-eq",
          type: "symbol_equation",
          label: "Equation 2 — Multi-Head Attention",
          latex:
            "\\operatorname{MultiHead}(Q,K,V) = \\operatorname{Concat}(\\operatorname{head}_1,\\dots,\\operatorname{head}_h)W^O",
          page: 5,
          summary:
            "Run h independent scaled dot-product attentions on learned subspaces of size d_model / h, concatenate them end-to-end, and recombine via W^O.",
          symbols: [
            {
              symbol: "h",
              latex: "h",
              name: "Number of heads",
              meaning: "Parallel attention specialists running side by side (h = 8 in base, h = 16 in big).",
              shapeOrUnit: "integer (typically 8–128)",
              whyItMatters: "Controls how many distinct relational patterns a layer can track simultaneously.",
            },
            {
              symbol: "head_i",
              latex: "\\operatorname{head}_i",
              name: "Single attention head",
              meaning: "Attention(QW_i^Q, KW_i^K, VW_i^V) computed inside the i-th subspace of dimension d_k.",
              shapeOrUnit: "ℝ^{n × d_v}",
              whyItMatters: "Produces its own separate softmax weight map—free from averaging interference.",
            },
            {
              symbol: "W_i^Q, K, V",
              latex: "W_i^Q, W_i^K, W_i^V",
              name: "Per-head projections",
              meaning: "Learned matrices carving different 64-dim perspectives out of the 512-dim residual stream.",
              shapeOrUnit: "ℝ^{d_model × d_k}",
              whyItMatters: "Specialize heads into syntax, coreference, positional offsets, or semantic copying.",
            },
            {
              symbol: "Concat",
              latex: "\\operatorname{Concat}",
              name: "Concatenation",
              meaning: "Stacks the h outputs of width d_v side by side back to full width h·d_v = d_model.",
              shapeOrUnit: "ℝ^{n × 512}",
              whyItMatters: "Preserves each head's findings intact rather than summing them blindly.",
            },
            {
              symbol: "W^O",
              latex: "W^O",
              name: "Output projection",
              meaning: "Learned square matrix mixing insights discovered across all h heads back into the model stream.",
              shapeOrUnit: "ℝ^{h·d_v × d_model}",
              whyItMatters: "Lets downstream tokens combine, say, the pronoun head with the tense head.",
            },
          ],
        },
        {
          id: "s4-scrub",
          type: "scrubbable_prose",
          title: "Head-Splitting Budget: Constant Params, Growing Maps",
          page: 5,
          lead: "Sweep the number of heads h for a fixed model width d_model = 512. Notice total Q/K/V/O weights never move, even while per-head width shrinks and softmax map memory rises.",
          variables: [
            {
              id: "d_model",
              label: "Model width (d_model)",
              min: 256,
              max: 2048,
              step: 64,
              defaultValue: 512,
              unit: "dim",
            },
            {
              id: "h",
              label: "Number of heads (h)",
              min: 1,
              max: 32,
              step: 1,
              defaultValue: 8,
              unit: "heads",
            },
          ],
          outputs: [
            {
              id: "d_k",
              label: "Per-head width (d_k = d_model / h)",
              expr: "d_model / h",
              format: "fixed1",
              unit: "dim",
              highlight: true,
            },
            {
              id: "proj_params",
              label: "Total Q/K/V/O weights",
              expr: "4 * d_model ^ 2",
              format: "compact",
              highlight: true,
            },
            {
              id: "head_weights",
              label: "Q/K/V weights per head",
              expr: "3 * d_model * (d_model / h)",
              format: "compact",
            },
            {
              id: "attn_cells",
              label: "Softmax cells stored (n=512)",
              expr: "h * 512 * 512",
              format: "compact",
            },
          ],
          insightTemplate:
            "With d_model = {{d_model}} split across h = {{h}} heads, each head gets {{d_k}} dimensions and {{head_weights}} Q/K/V weights. Total projection weights stay frozen at {{proj_params}}—yet storing all head attention grids at n = 512 grows to {{attn_cells}} floats.",
        },
        {
          id: "s4-predict",
          type: "predict_check",
          prompt:
            "Holding total projection parameters constant (d_model = 512), what happened in Vaswani et al.'s ablation when they dropped from 8 heads down to 1 single 512-dim head?",
          page: 9,
          options: [
            {
              id: "better",
              label: "1 head scored higher because a 512-dim dot product is far more expressive.",
              isBest: false,
              feedback:
                "Surprisingly, the opposite occurred! A single softmax map forces every relationship to fight inside one weighted average, hurting translation quality by 0.9 BLEU.",
            },
            {
              id: "worse",
              label: "1 head scored 0.9 BLEU worse (24.9 vs. 25.8) due to losing parallel attention subspaces.",
              isBest: true,
              feedback:
                "Spot on. On newstest2013, 1 head scored 24.9 BLEU while 8 heads (d_k = 64) and 16 heads (d_k = 32) both hit 25.8 BLEU. Too many heads (32, d_k = 16) then dipped back to 25.4.",
            },
            {
              id: "same",
              label: "Both scored identically since total compute and parameter count match.",
              isBest: false,
              feedback:
                "Matching parameter count doesn't guarantee equal inductive bias. Parallel heads allow multiple simultaneous focus patterns per token—worth a full +0.9 BLEU.",
            },
          ],
        },
      ],
    },

    // ──────────────────────────────────────────────────────────────────────────
    // SECTION 5 · Positional Encoding (Waves Instead of Order Loops)
    // ──────────────────────────────────────────────────────────────────────────
    {
      id: "positional-encoding",
      number: "5",
      title: "Positional Encoding: Waves Instead of Order Loops",
      kicker: "Injecting Geometry",
      pageStart: 6,
      pageEnd: 6,
      summary:
        "Because attention has no built-in sense of order, the Transformer adds a chord of sine and cosine waves across dimensions—so any relative shift becomes a simple linear rotation.",
      readMinutes: 3,
      blocks: [
        {
          id: "s5-prose",
          type: "prose",
          heading: "Order Without Counting",
          page: 6,
          depth: {
            intuition:
              "Drop a Transformer's attention layer onto a shuffled bag of words and it produces the exact same weights—it literally cannot tell \"dog bit man\" from \"man bit dog.\" How do you teach position without reintroducing a slow loop? Think of an analog clock face. One tiny dimension ticks fast like a seconds hand; another swings slowly like a minute hand; another barely creeps like an hour hand. Every position in a sentence gets its own unique musical chord of fast and slow ripples.",
            standard:
              "Section 3.5 injects order directly into the input embeddings using fixed sine and cosine waves of geometrically spaced wavelengths—from 2π up to 10,000·2π—so even dimensions carry sin and odd dimensions carry cos. Why sinusoids instead of learned position vectors? First, Table 3 shows they match learned embeddings almost identically (25.8 vs. 25.7 BLEU). Second, because sin(α+β) and cos(α+β) expand linearly in sin(α) and cos(α), any fixed offset k can be represented as a linear transformation of PE_{pos}—making relative distance easy for attention heads to attend to, while potentially extrapolating past training lengths.",
            deep:
              "Consider each frequency pair (2i, 2i+1) with angular frequency ω_i = 10000^{-2i/d_model}. Shifting a token by offset k multiplies the 2D vector [sin(ω_i pos), cos(ω_i pos)]ᵀ by a pure 2×2 rotation matrix R(ω_i k) = [[cos(ω_i k), sin(ω_i k)], [−sin(ω_i k), cos(ω_i k)]], strictly independent of pos! Note one subtle caveat discovered after 2017: while PE_{pos+k} is a linear function of PE_{pos}, standard dot-product inner products PE_{pos}ᵀ PE_{pos+k} = ∑_i cos(ω_i k) are symmetric in k and get mixed with content projections W^Q, W^K. That insight later motivated Rotary Position Embeddings (RoPE), which apply R(ω_i pos) multiplicatively directly inside Q and K.",
          },
          sidenote:
            "Adding PE (rather than concatenating it) keeps tensor width at d_model = 512. Because embeddings are scaled up by √512 ≈ 22.6 before addition, the ±1 waves nudge directions gently without erasing semantics.",
        },
        {
          id: "s5-eq",
          type: "symbol_equation",
          label: "Equation 3 — Sinusoidal Positional Encoding",
          latex:
            "\\mathrm{PE}_{(pos,2i)} = \\sin\\!\\left(\\frac{pos}{10000^{2i/d_{\\text{model}}}}\\right), \\quad \\mathrm{PE}_{(pos,2i+1)} = \\cos\\!\\left(\\frac{pos}{10000^{2i/d_{\\text{model}}}}\\right)",
          page: 6,
          summary:
            "Assign each embedding coordinate pair a unique frequency forming a geometric progression—rapid oscillations in early dimensions, gentle drifts in late ones.",
          symbols: [
            {
              symbol: "pos",
              latex: "pos",
              name: "Token position",
              meaning: "Zero-indexed slot of the word inside the sequence (0, 1, 2, …).",
              shapeOrUnit: "integer ≥ 0",
              whyItMatters: "Indexes which phase along every wave gets stamped onto the token.",
            },
            {
              symbol: "i",
              latex: "i",
              name: "Dimension pair index",
              meaning: "Selects the frequency band across the embedding vector (0 ≤ i < d_model / 2).",
              shapeOrUnit: "0 … 255 (base)",
              whyItMatters: "Low i encodes fine neighbor order; high i encodes broad document position.",
            },
            {
              symbol: "d_model",
              latex: "d_{\\text{model}}",
              name: "Model width",
              meaning: "Total embedding size (512 in base Transformer), setting the spacing of wavelengths.",
              shapeOrUnit: "integer (512)",
              whyItMatters: "Ensures smooth coverage from tight local ripples to ultra-long arcs.",
            },
            {
              symbol: "10000",
              latex: "10000",
              name: "Wavelength base",
              meaning: "Max wavelength multiplier, producing periods from 2π up to 2π·10000 ≈ 62,832 tokens.",
              shapeOrUnit: "constant",
              whyItMatters: "Prevents chords from repeating early across realistic sentence lengths.",
            },
            {
              symbol: "sin / cos",
              latex: "\\sin, \\cos",
              name: "Quadrature pair",
              meaning: "Paired phase-shifted waves whose shift by offset k is a pure 2×2 rotation matrix.",
              shapeOrUnit: "bounded in [−1, 1]",
              whyItMatters: "Enables relative-distance arithmetic and stable, zero-parameter values.",
            },
          ],
        },
        {
          id: "s5-sim",
          type: "embedded_sim",
          title: "Watch Three Embedding Dimensions Oscillate Across Position",
          prompt:
            "Hover across token positions x = 0…64. Notice i = 0 acts like a seconds hand, i = 64 completes one calm wave, and i = 160 barely glides—uniquely fingerprinting every slot. Drag freqScale to compress or stretch the base clock.",
          page: 6,
          parameters: [
            {
              id: "freqScale",
              label: "Frequency multiplier",
              min: 0.2,
              max: 2.0,
              step: 0.05,
              defaultValue: 1.0,
              anchorIds: [],
              plainHelp:
                "1.0 matches the exact Vaswani et al. waves. Lower values stretch periods further; higher values pack cycles tighter.",
            },
          ],
          model: {
            kind: "curve_lab",
            xLabel: "Token position (pos)",
            yLabel: "PE wave value",
            xMin: 0,
            xMax: 64,
            yMin: -1.2,
            yMax: 1.2,
            series: [
              {
                id: "pe-0",
                label: "i = 0 (fast, λ = 2π)",
                expr: "sin(freqScale * x / 10000^(2 * 0 / 512))",
                color: "#0F766E",
              },
              {
                id: "pe-64",
                label: "i = 64 (medium, λ = 20π)",
                expr: "sin(freqScale * x / 10000^(2 * 64 / 512))",
                color: "#D97706",
              },
              {
                id: "pe-160",
                label: "i = 160 (slow, λ ≈ 1,987)",
                expr: "sin(freqScale * x / 10000^(2 * 160 / 512))",
                color: "#4F46E5",
                dashed: true,
              },
            ],
            equationLabel: "sin(freqScale · pos / 10000^(2i/512))",
          },
          callout:
            "Every vertical slice hits a unique triple of heights—just like binary counting, except smooth, continuous, and differentiable.",
        },
      ],
    },

    // ──────────────────────────────────────────────────────────────────────────
    // SECTION 6 · Computational Complexity (Paper Table 1)
    // ──────────────────────────────────────────────────────────────────────────
    {
      id: "complexity",
      number: "6",
      title: "Computational Complexity (Paper Table 1)",
      kicker: "Theory Scorecard",
      pageStart: 6,
      pageEnd: 7,
      summary:
        "Table 1 weighs four sequence layers across three axes: total operations per layer, sequential steps blocking parallelism, and maximum path length between distant tokens.",
      readMinutes: 2,
      blocks: [
        {
          id: "s6-prose",
          type: "prose",
          heading: "Reading Table 1 Like a Systems Architect",
          page: 6,
          depth: {
            intuition:
              "When engineers pick a road network, they don't just count total asphalt—they ask how many stoplights block traffic and how many transfers connect two distant cities. Table 1 grades four neural architectures the exact same way. Self-Attention has zero stoplights and zero transfers: every token reaches every other token directly in one hop.",
            standard:
              "Section 4 evaluates Self-Attention against Recurrent, Convolutional, and Restricted Self-Attention (limiting attention to a local window of size r around each token). Two regimes matter: first, typical sentences have n < d (say, 40 words vs. width 512), where Self-Attention beats RNNs even on raw FLOPs; second, for ultra-long sequences where n ≫ d, Restricted Self-Attention trims cost to O(r·n·d) at the price of a longer path length O(n/r)—a direct precursor to sliding-window attention in Mistral and Longformer.",
            deep:
              "A single convolutional layer of kernel width k < n cannot link all position pairs; stacking contiguous layers yields O(n/k) path length, or O(log_k n) using dilated convolutions (WaveNet/ByteNet). Separable convolutions lower FLOPs to O(k·n·d + n·d²), yet even k = 3 costs more than a dense self-attention layer whenever n < k·d. Self-attention therefore uniquely sits at the Pareto corner (Sequential Ops = O(1), Max Path = O(1)), leaving only its quadratic n²d term exposed when context length outgrows model width.",
          },
          sidenote:
            "Section 4 also points out a bonus benefit that doesn't appear in Table 1: interpretability. Attention weights let researchers inspect which heads specialize in syntax vs. coreference (Appendix Figures 3–5).",
        },
        {
          id: "s6-table",
          type: "table_explorer",
          title: "Paper Table 1 — Per-Layer Complexity & Path Length",
          caption:
            "Exact asymptotic bounds from Vaswani et al. (p. 6). Bars compare Maximum Path Length at n = 512, d = 512, kernel width k = 3, local window r = 32 (lower is better).",
          page: 6,
          metricLabel: "Max Path Length (n=512)",
          metricUnit: "hops",
          higherIsBetter: false,
          columns: [
            "Complexity / Layer",
            "Sequential Ops",
            "Max Path Length",
            "Ops (n=512, d=512)",
          ],
          rows: [
            {
              id: "sa",
              label: "Self-Attention",
              values: ["O(n² · d)", "O(1)", "O(1)", "134.2M"],
              numericScore: 1,
              note: "Direct 1-hop link between every token pair and full parallelism across n. Cheaper than RNNs whenever n < d.",
              highlight: true,
              tag: "Winner",
            },
            {
              id: "conv",
              label: "Convolutional (dilated, k=3)",
              values: ["O(k · n · d²)", "O(1)", "O(log_k n)", "402.7M"],
              numericScore: 6,
              note: "Fully parallel per layer, but needs ⌈log₃(512)⌉ = 6 stacked layers for opposite ends of a 512-token input to meet, at k× higher FLOPs than an RNN.",
              tag: "k = 3",
            },
            {
              id: "sa-r",
              label: "Self-Attention (restricted, r=32)",
              values: ["O(r · n · d)", "O(1)", "O(n / r)", "8.4M"],
              numericScore: 16,
              note: "Limits each token to a neighborhood of size r = 32. Slashes FLOPs 16× at n = 512, foreshadowing modern sliding-window attention.",
              tag: "Local",
            },
            {
              id: "rnn",
              label: "Recurrent (RNN / LSTM)",
              values: ["O(n · d²)", "O(n)", "O(n)", "134.2M"],
              numericScore: 512,
              note: "Matches Self-Attention FLOPs at n = d = 512, but demands 512 sequential steps and 512 hops for word 1 to influence word 512.",
              tag: "Serial",
            },
          ],
        },
      ],
    },

    // ──────────────────────────────────────────────────────────────────────────
    // SECTION 7 · Training, WMT'14 Results & Ablations (Tables 2 & 3)
    // ──────────────────────────────────────────────────────────────────────────
    {
      id: "results",
      number: "7",
      title: "Training, WMT'14 Results & Ablations",
      kicker: "Empirical Proof",
      pageStart: 7,
      pageEnd: 9,
      summary:
        "A single Transformer shattered every prior ensemble on English–German and English–French translation using a fraction of the FLOPs—and Table 3 pinpoints which design choices actually mattered.",
      readMinutes: 4,
      blocks: [
        {
          id: "s7-prose",
          type: "prose",
          heading: "The Quiet Engineering Recipe Behind the Headline Score",
          page: 7,
          depth: {
            intuition:
              "Great architectures rarely win on diagrams alone; careful training turns a clever sketch into a champion. The authors trained on batches packed with roughly 25,000 source and target words, gently warmed up the learning rate over the first 4,000 steps so early weights wouldn't explode, deliberately dropped 10% of neuron connections, and softened hard 100%-certain labels to 90% certainty (label smoothing). Even on modest 2017 hardware—eight NVIDIA P100 GPUs—the base model finished in twelve hours.",
            standard:
              "Section 5 details the training recipe on WMT'14 EN–DE (~4.5M sentence pairs, 37K shared BPE tokens) and EN–FR (~36M pairs, 32K WordPiece tokens). They used Adam (β₁ = 0.9, β₂ = 0.98, ε = 10⁻⁹) with an inverse-square-root decay after linear warmup: lrate = d_model^{-0.5} · min(step^{-0.5}, step · warmup^{-1.5}) at warmup = 4,000. Regularization combined residual dropout P_drop = 0.1 (0.3 on big EN–DE) with label smoothing ε_ls = 0.1—hurting perplexity slightly, yet boosting BLEU and calibration. Base trained for 100K steps (~12 hours); Big trained for 300K steps (~3.5 days), averaging the final 5 (base) or 20 (big) checkpoints.",
            deep:
              "Compare the two headline tables carefully: Table 2 reports test-set BLEU on WMT'14 newstest2014 alongside estimated single-training-run FLOPs (computed by multiplying training time, GPU count, and sustained P100 precision throughput). Transformer (base) beats the ConvS2S *ensemble* (27.3 vs. 26.36) while using 23× fewer FLOPs (3.3×10¹⁸ vs. 7.7×10¹⁹). Note the well-known discrepancy on EN–FR for Transformer (big): Table 2 and the abstract report 41.8 BLEU (the final updated score), whereas a sentence in Section 6.1 prints 41.0. Table 3 switches to the WMT'14 EN–DE *development* set (newstest2013) with a single un-averaged model run for 100K steps so every ablation changes one knob cleanly.",
          },
          sidenote:
            "Section 6.3 also proved the Transformer wasn't just a translation trick: on English Constituency Parsing (WSJ), it reached 91.3 F1 (92.7 semi-supervised) with almost no task-specific tuning.",
        },
        {
          id: "s7-table2",
          type: "table_explorer",
          title: "Paper Table 2 — WMT'14 Translation Quality (newstest2014)",
          caption:
            "Real BLEU test scores and estimated EN–DE training FLOPs from Vaswani et al. (p. 8). Even the single base Transformer beat every previous multi-model ensemble.",
          page: 8,
          metricLabel: "EN–DE BLEU (test)",
          metricUnit: "BLEU",
          higherIsBetter: true,
          columns: ["EN–DE BLEU", "EN–FR BLEU", "EN–DE FLOPs", "Architecture"],
          rows: [
            {
              id: "bytenet",
              label: "ByteNet",
              values: ["23.75", "—", "—", "Single CNN"],
              numericScore: 23.75,
              note: "Early non-recurrent dilated CNN baseline showing sequence modeling without RNNs was viable.",
            },
            {
              id: "gnmt",
              label: "GNMT + RL",
              values: ["24.6", "39.92", "2.3 × 10¹⁹", "Single RNN"],
              numericScore: 24.6,
              note: "Google's production LSTM translation system trained with reinforcement learning for BLEU.",
            },
            {
              id: "convs2s",
              label: "ConvS2S",
              values: ["25.16", "40.46", "9.6 × 10¹⁸", "Single CNN"],
              numericScore: 25.16,
              note: "Strong gated convolutional encoder–decoder—about 3× more FLOPs than Transformer (base) yet 2.1 BLEU behind.",
            },
            {
              id: "moe",
              label: "MoE",
              values: ["26.03", "40.56", "2.0 × 10¹⁹", "Single RNN+MoE"],
              numericScore: 26.03,
              note: "Sparsely-gated Mixture-of-Experts LSTM adding massive parameter capacity at similar compute.",
            },
            {
              id: "gnmt-ens",
              label: "GNMT + RL Ensemble",
              values: ["26.30", "41.16", "1.8 × 10²⁰", "Ensemble"],
              numericScore: 26.3,
              note: "Combining multiple RNN models demanded ~55× more FLOPs than Transformer (base) and still trailed by 1.0 BLEU.",
              tag: "Ensemble",
            },
            {
              id: "conv-ens",
              label: "ConvS2S Ensemble",
              values: ["26.36", "41.29", "7.7 × 10¹⁹", "Ensemble"],
              numericScore: 26.36,
              note: "Best prior published system on EN–DE—surpassed by a single Transformer (big) by +2.04 BLEU.",
              tag: "Ensemble",
            },
            {
              id: "tf-base",
              label: "Transformer (base)",
              values: ["27.3", "38.1", "3.3 × 10¹⁸", "Single (65M)"],
              numericScore: 27.3,
              note: "Trained 12 hours on 8 P100 GPUs. Beat every single model AND every ensemble on EN–DE at the lowest training cost in the table.",
              highlight: true,
              tag: "Base",
            },
            {
              id: "tf-big",
              label: "Transformer (big)",
              values: ["28.4", "41.8", "2.3 × 10¹⁹", "Single (213M)"],
              numericScore: 28.4,
              note: "d_model = 1024, d_ff = 4096, h = 16, P_drop = 0.3. Set a new EN–DE record (+2.0 BLEU) and matched GNMT FLOPs. (Table 2 / abstract report 41.8 EN–FR; §6.1 text prints 41.0.)",
              highlight: true,
              tag: "SOTA",
            },
          ],
        },
        {
          id: "s7-table3",
          type: "table_explorer",
          title: "Paper Table 3 — Architecture Ablations (newstest2013 dev)",
          caption:
            "Controlled single-variable edits on the EN–DE dev set (p. 9). Watch how head count, key size, dropout, label smoothing, and positional encoding shift BLEU.",
          page: 9,
          metricLabel: "EN–DE BLEU (dev)",
          metricUnit: "BLEU",
          higherIsBetter: true,
          columns: ["Group", "Change vs. Base", "Params", "BLEU (dev)"],
          rows: [
            {
              id: "ab-big",
              label: "Transformer (big)",
              values: ["big", "d=1024, h=16, P_drop=0.3", "213M", "26.4"],
              numericScore: 26.4,
              note: "Scaling width, FFN (4096), heads (16), and dropout (0.3) lifts dev BLEU by +0.6 over base.",
              highlight: true,
              tag: "Best",
            },
            {
              id: "ab-base",
              label: "Base (h=8, d_k=64)",
              values: ["base", "N=6, d=512, ε_ls=0.1", "65M", "25.8"],
              numericScore: 25.8,
              note: "Reference configuration: 8 heads, d_k = d_v = 64, sinusoidal PE, P_drop = 0.1, ε_ls = 0.1.",
              highlight: true,
              tag: "Base",
            },
            {
              id: "ab-h16",
              label: "(A) 16 heads (d_k=32)",
              values: ["(A) Heads", "h=16, d_k=d_v=32", "65M", "25.8"],
              numericScore: 25.8,
              note: "Ties the base model—confirming an 8–16 head sweet spot before subspaces become too narrow.",
            },
            {
              id: "ab-eps02",
              label: "(D) Label smoothing ε_ls=0.2",
              values: ["(D) Reg.", "ε_ls=0.2 (vs. 0.1)", "65M", "25.7"],
              numericScore: 25.7,
              note: "Stronger label smoothing nearly matches base (25.7 vs 25.8); removing it (ε_ls=0.0) dropped to 25.3.",
            },
            {
              id: "ab-learned",
              label: "(E) Learned positional emb.",
              values: ["(E) Pos. Enc.", "Learned vs. Sinusoidal", "65M", "25.7"],
              numericScore: 25.7,
              note: "Virtually identical to fixed sinusoids (25.8)—showing sinusoids give extrapolation upside for free.",
              tag: "PE",
            },
            {
              id: "ab-h4",
              label: "(A) 4 heads (d_k=128)",
              values: ["(A) Heads", "h=4, d_k=d_v=128", "65M", "25.5"],
              numericScore: 25.5,
              note: "Slight dip (−0.3 BLEU) as fewer parallel subspaces compete to track distinct relationships.",
            },
            {
              id: "ab-p02",
              label: "(D) Higher dropout P_drop=0.2",
              values: ["(D) Reg.", "P_drop=0.2 (vs. 0.1)", "65M", "25.5"],
              numericScore: 25.5,
              note: "Slightly too aggressive on the 65M base model (−0.3 BLEU). The 213M big model instead needed 0.3.",
            },
            {
              id: "ab-h32",
              label: "(A) 32 heads (d_k=16)",
              values: ["(A) Heads", "h=32, d_k=d_v=16", "65M", "25.4"],
              numericScore: 25.4,
              note: "Too many micro-heads starve each subspace of capacity to compute subtle compatibility.",
            },
            {
              id: "ab-dk16",
              label: "(B) Shrunk key size d_k=16",
              values: ["(B) Key dim", "d_k=16 (kept h=8)", "58M", "25.1"],
              numericScore: 25.1,
              note: "Directly proves determining compatibility is subtle: shrinking d_k from 64 to 16 costs 0.7 BLEU.",
            },
            {
              id: "ab-h1",
              label: "(A) Single head (d_k=512)",
              values: ["(A) Heads", "h=1, d_k=d_v=512", "65M", "24.9"],
              numericScore: 24.9,
              note: "Worst head split (−0.9 BLEU vs. 8 heads): averaging competing attention targets blurs representations.",
              tag: "−0.9",
            },
            {
              id: "ab-p00",
              label: "(D) No dropout (P_drop=0.0)",
              values: ["(D) Reg.", "P_drop=0.0 (vs. 0.1)", "65M", "24.6"],
              numericScore: 24.6,
              note: "Single biggest drop in Table 3 (−1.2 BLEU): unregularized attention stacks overfit sharply.",
              tag: "Worst",
            },
          ],
        },
      ],
    },

    // ──────────────────────────────────────────────────────────────────────────
    // SECTION 8 · Why It Endured & Where It Struggles
    // ──────────────────────────────────────────────────────────────────────────
    {
      id: "legacy",
      number: "8",
      title: "Why It Endured & Where It Struggles",
      kicker: "Conclusion & Legacy",
      pageStart: 10,
      pageEnd: 15,
      summary:
        "Almost every frontier model since 2017—from GPT and BERT to ViT and AlphaFold—runs on this blueprint, patched with FlashAttention, RoPE, and KV optimizations to tame its quadratic cost.",
      readMinutes: 2,
      blocks: [
        {
          id: "s8-prose",
          type: "prose",
          heading: "The Blueprint That Ate Every Modality",
          page: 10,
          depth: {
            intuition:
              "When Vaswani et al. concluded they were \"excited about the future of attention-based models\" across text, images, audio, and video, it sounded ambitious. Within five years, the exact same block was writing code, diagnosing X-rays, predicting protein folds, and generating video. Why did it survive almost unchanged? Because GPUs love big flat matrix multiplications, and attention turns practically any collection of pieces—words, image patches, amino acids—into a conversation.",
            standard:
              "Remarkably, the core recipe from pages 3–6 still powers modern LLMs, usually with just four targeted upgrades. First, Pre-LN and RMSNorm replaced Post-LN so 100+ layer networks train smoothly. Second, SwiGLU gated FFNs replaced plain ReLU. Third, Rotary Position Embeddings (RoPE) replaced additive sinusoids, baking relative distances cleanly into Q and K dot products. Fourth, FlashAttention rewrote the exact same softmax equation using tiled GPU SRAM so memory falls from O(n²) to O(n) while accelerating wall-clock throughput. Yet the underlying FLOP curve remains quadratic—making million-token contexts expensive without grouped-query attention (GQA), sparse patterns, or hybrid state-space layers.",
            deep:
              "The architectural fault line was already visible in Table 1: during training, teacher forcing exploits O(1) parallel steps; during autoregressive decoding, generating m tokens still requires m sequential forward passes. Without a KV cache, decoding costs O(m² d) per layer; with a KV cache, compute drops to O(m d) per token, shifting inference straight into memory-bandwidth territory—reading gigabytes of cached Keys and Values out of HBM for every single emitted token. That tension drives today's frontier systems work: Multi-Query / Grouped-Query Attention (MQA/GQA), Multi-Head Latent Attention (MLA), speculative decoding, PagedAttention, Ring Attention, and hybrid SSM–Transformer designs. Look at the paper's own Appendix (pp. 13–15) to witness the first human glimpse of those specialized induction and coreference heads waking up.",
          },
          sidenote:
            "Appendix Figure 4 (p. 14) visualizes the paper's real sentence: \"The Law will never be perfect, but its application should be just...\" — showing individual heads snapping 'its' directly back to 'Law'.",
        },
        {
          id: "s8-predict",
          type: "predict_check",
          prompt:
            "A team upgrades their Transformer's context window from 4,096 tokens to 128,000 tokens (a 32× longer sequence). By roughly what factor does the naive n × n attention score matrix grow per head?",
          page: 6,
          options: [
            {
              id: "lin",
              label: "32× larger — memory and pairwise scores scale linearly with context length.",
              isBest: false,
              feedback:
                "Linear 32× growth applies to the token embeddings and FFN activations—not the all-pairs QKᵀ attention matrix, which compares every token against every other token.",
            },
            {
              id: "quad",
              label: "1,024× larger (32²) — every token attends to all 128,000 tokens.",
              isBest: true,
              feedback:
                "Exact! Because naive attention computes n² pairwise scores, multiplying n by 32 multiplies QKᵀ by 32² = 1,024. That explosion is precisely why FlashAttention (tiled online softmax avoiding materializing the n×n matrix in HBM) and KV-cache compression became indispensable.",
            },
            {
              id: "const",
              label: "It stays constant because d_model didn't change.",
              isBest: false,
              feedback:
                "Parameter weights stay constant when d_model is fixed, but runtime activations and pairwise scores depend directly on n × n—making long context a memory and FLOP cliff.",
            },
          ],
        },
      ],
    },
  ],
};
