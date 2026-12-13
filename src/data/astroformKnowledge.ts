import {
  AgentSettings,
  Campaign,
  KnowledgeDocument,
  Product,
  Prospect,
  ScoringWeights,
} from '../types/domain';

export const ASTROFORM_PRODUCTS: Product[] = [
  {
    id: 'beauty-store',
    name: 'Beauty Store',
    targetCategories: ['Centros de estética', 'Perfumerías', 'Peluquerías'],
    summary: 'Solución digital orientada a centros de estética, cosmética y belleza.',
    description:
      'Permite presentar servicios, tratamientos, productos y solicitudes de turnos según la configuración contratada.',
    demoUrl: 'https://beauty-store.astroform.online/',
    features: [
      'Catálogo visual de tratamientos y productos',
      'Solicitud de turnos online según configuración contratada',
      'Canal directo hacia WhatsApp comercial',
      'Diseño adaptable a celulares y escritorio',
    ],
    pricingNote: 'Precio editable — definir según alcance y módulos contratados.',
  },
  {
    id: 'barber-agenda',
    name: 'Barber Agenda',
    targetCategories: ['Barberías', 'Peluquerías'],
    summary: 'Solución orientada a barberías y peluquerías.',
    description:
      'Permite presentar servicios, profesionales y gestionar solicitudes de turnos según la configuración contratada.',
    demoUrl: 'https://barber-agenda.astroform.online/',
    features: [
      'Presentación de servicios, cortes y precios',
      'Perfiles de barberos / profesionales',
      'Gestión de solicitudes de turnos por horario o sucursal',
      'Recordatorio / derivación a WhatsApp',
    ],
    pricingNote: 'Precio editable — definir según cantidad de sucursales y módulos.',
  },
  {
    id: 'patient-flow',
    name: 'Patient Flow',
    targetCategories: [
      'Consultorios odontológicos',
      'Centros de kinesiología',
      'Profesionales de la salud',
    ],
    summary: 'Solución orientada a profesionales de la salud y consultorios.',
    description:
      'Enfocada en presencia profesional, comunicación clara con pacientes y organización de solicitudes de atención.',
    features: [
      'Presencia institucional clara para consultorios y especialistas',
      'Presentación de especialidades, obras sociales / prepagas y sedes',
      'Organización de solicitudes de atención y consultas',
    ],
    pricingNote: 'Precio editable — definir según cantidad de profesionales y sedes.',
    complianceNote:
      'No prometer gestión de historias clínicas electrónicas ni cumplimiento de normativas sanitarias sin validación expresa.',
  },
  {
    id: 'dossier',
    name: 'Dossier',
    targetCategories: [
      'Estudios jurídicos',
      'Estudios de arquitectura',
      'Profesionales de la salud',
    ],
    summary:
      'Portfolio profesional orientado a médicos, psicólogos, arquitectos, abogados y otros profesionales independientes.',
    description:
      'Permite presentar trayectoria, servicios, proyectos y canales de contacto de manera clara y profesional.',
    features: [
      'Presentación de trayectoria, matrícula y especialidades',
      'Galería de casos o proyectos realizados',
      'Formulario de consulta y acceso directo a canales de contacto',
    ],
    pricingNote: 'Precio editable — definir según secciones y personalización visual.',
  },
  {
    id: 'electro',
    name: 'Electro',
    targetCategories: ['Comercios de tecnología', 'Comercios minoristas'],
    summary: 'Solución de comercio electrónico con funcionalidades de inteligencia artificial.',
    description:
      'Orientada principalmente a comercios de tecnología y productos electrónicos que necesitan catálogo ágil y asistencia al comprador.',
    demoUrl: 'https://ecomerce-template-lovat.vercel.app/',
    features: [
      'Catálogo de productos con búsqueda y filtrado',
      'Asistencia inteligente para comparar o recomendar productos',
      'Flujo de pedido o consulta comercial optimizado',
    ],
    pricingNote: 'Precio editable — definir según tamaño de catálogo e integraciones.',
  },
  {
    id: 'desarrollo-a-medida',
    name: 'Desarrollo a medida',
    targetCategories: ['Comercios minoristas', 'Comercios de tecnología', 'Estudios de arquitectura'],
    summary: 'Diseño y desarrollo de aplicaciones web personalizadas según los requerimientos del cliente.',
    description:
      'Arquitectura y experiencia digital construida desde cero para necesidades operativas o comerciales específicas.',
    features: [
      'Relevamiento y diseño UX/UI personalizado',
      'Integración con flujos internos y herramientas externas',
      'Escalabilidad y mantenimiento evolutivo',
    ],
    pricingNote: 'Cotización a medida según horas de diseño, desarrollo e integraciones.',
  },
];

export const DEFAULT_SCORING_WEIGHTS: ScoringWeights = {
  productFit: 25,
  digitalNeed: 30,
  commercialActivity: 15,
  infoQuality: 10,
  contactChannel: 20,
};

export const DEFAULT_AGENT_SETTINGS: Omit<AgentSettings, 'ownerId' | 'updatedAt'> = {
  model: 'gemini-4-hydrogen',
  tone: 'Profesional, cercano y consultivo (español argentino)',
  language: 'Español (Argentina)',
  targetCountry: 'Argentina',
  priorityProducts: ['beauty-store', 'barber-agenda', 'patient-flow'],
  operationMode: 'asistido',
  searchLimit: 20,
  monthlyApiBudgetUsd: 20,
  scoringWeights: DEFAULT_SCORING_WEIGHTS,
};

export function createDefaultKnowledgeDocuments(ownerId: string): KnowledgeDocument[] {
  const now = new Date().toISOString();
  const baseDocs: Array<Omit<KnowledgeDocument, 'ownerId' | 'createdAt' | 'updatedAt'>> = [
    {
      id: 'kb-identidad',
      category: 'Identidad empresarial',
      title: 'Astroform — Estudio de diseño web y soluciones de software',
      summary: 'Quiénes somos, sitio oficial y enfoque comercial.',
      content:
        'Astroform (https://www.astroform.online/) es un estudio de diseño web y soluciones de software que desarrolla productos digitales personalizados para comercios, profesionales independientes y pequeñas empresas. Priorizamos propuestas personalizadas sobre el envío masivo de mensajes.',
      demoUrl: 'https://www.astroform.online/',
      isDefault: true,
    },
    {
      id: 'kb-propuesta-valor',
      category: 'Propuesta de valor',
      title: 'Propuesta de valor comercial de Astroform',
      summary: 'Soluciones modernas, personalizables y accesibles para mejorar presencia y ventas.',
      content:
        'Ofrecemos soluciones digitales modernas, personalizables y accesibles que mejoran la presencia digital, ordenan la captación de consultas o solicitudes de turnos y facilitan la comunicación directa con clientes sin fricción técnica.',
      isDefault: true,
    },
    ...ASTROFORM_PRODUCTS.map((p) => ({
      id: `kb-prod-${p.id}`,
      category: 'Catálogo de productos' as const,
      title: p.name,
      summary: p.summary,
      content: `${p.description}\n\nFuncionalidades incluidas según configuración:\n- ${p.features.join('\n- ')}${p.complianceNote ? `\n\nNota importante: ${p.complianceNote}` : ''}`,
      demoUrl: p.demoUrl,
      pricingNote: p.pricingNote,
      isDefault: true,
    })),
    {
      id: 'kb-precios',
      category: 'Precios',
      title: 'Política de precios y presupuestos (Editable)',
      summary: 'Lineamientos para cotizar sin inventar tarifas no confirmadas.',
      content:
        'Los precios finales se confirman según el producto elegido, personalización visual, cantidad de secciones/profesionales y necesidades de dominio/hosting. No inventar promociones ni valores cerrados sin confirmación del equipo comercial (Axel o Cintia).',
      pricingNote: 'Definir rango base por producto desde esta ficha cuando esté aprobado.',
      isDefault: true,
    },
    {
      id: 'kb-demos',
      category: 'Demostraciones',
      title: 'Enlaces oficiales de demostración',
      summary: 'Demos interactivas verificadas para compartir cuando el prospecto pida ver ejemplos.',
      content:
        '- Beauty Store: https://beauty-store.astroform.online/\n- Barber Agenda: https://barber-agenda.astroform.online/\n- Electro: https://ecomerce-template-lovat.vercel.app/\n- Sitio oficial Astroform: https://www.astroform.online/\nNota: En el primer contacto frío, evitar enviar enlaces innecesarios salvo que el prospecto los solicite o aporten contexto puntual.',
      isDefault: true,
    },
    {
      id: 'kb-objeciones',
      category: 'Objeciones',
      title: 'Objeciones comerciales frecuentes y respuestas recomendadas',
      summary: 'Cómo responder sin prometer resultados garantizados.',
      content:
        '1. "Ya tengo Instagram": Instagram es excelente para vidriera y comunidad, pero una web ordenada centraliza servicios, precios orientativos, horarios y solicitudes de turno sin que el cliente tenga que buscar entre historias.\n2. "Ahora no tengo tiempo": Nos encargamos de la estructura y la carga inicial a partir de la información pública o material que ya tienen.\n3. "¿Cuánto cuesta?": Ofrecemos una reunión breve de 15 minutos para entender qué necesitan y pasar un presupuesto cerrado y acorde al tamaño del comercio.',
      isDefault: true,
    },
    {
      id: 'kb-condiciones',
      category: 'Condiciones de contratación',
      title: 'Condiciones generales, hosting, dominios y mantenimiento',
      summary: 'Aspectos operativos sujetos a propuesta formal.',
      content:
        'Las condiciones de entrega, forma de pago, registro/delegación de dominio (.com.ar / .com), alojamiento web y mantenimiento mensual se detallan explícitamente en el presupuesto escrito antes de iniciar el proyecto. No asumir ni prometer cláusulas no aprobadas.',
      isDefault: true,
    },
    {
      id: 'kb-politicas',
      category: 'Políticas comerciales',
      title: 'Buenas prácticas de contacto y respeto de bajas',
      summary: 'Reglas obligatorias de prospección responsable.',
      content:
        'Astroform no realiza spam ni envíos masivos automatizados. Cada contacto comercial debe estar autorizado, dirigido a un canal público apropiado y basado en observaciones reales del negocio. Si una persona o comercio solicita no ser contactado, se marca inmediatamente como "No contactar" de forma permanente.',
      isDefault: true,
    },
  ];

  return baseDocs.map((d) => ({
    ...d,
    ownerId,
    createdAt: now,
    updatedAt: now,
  }));
}

export function createDemoProspects(ownerId: string): Prospect[] {
  const now = new Date();
  const iso = (daysAgo: number) =>
    new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000).toISOString();

  return [
    {
      id: 'demo-prospect-1',
      ownerId,
      businessName: '[DEMO] Aura Estética Integral',
      category: 'Centros de estética',
      city: 'Rosario',
      province: 'Santa Fe',
      country: 'Argentina',
      neighborhood: 'Centro',
      address: 'Bv. Oroño 842, Rosario (Dato ficticio de demostración)',
      phone: '+54 9 341 555-0142',
      rating: 4.8,
      reviewCount: 112,
      digitalPresence: 'Perfil activo en mapas; no se encontró evidencia pública de web propia ni agenda online.',
      source: 'Modo demostración (ficticio)',
      queriedAt: iso(2),
      status: 'Calificado',
      recommendedProductId: 'beauty-store',
      leadScore: 86,
      confidence: 'alta',
      scoreBreakdown: {
        productFit: { score: 24, max: 25, reason: 'Rubro estética coincide directamente con Beauty Store.' },
        digitalNeed: { score: 27, max: 30, reason: 'Sin evidencia pública de web ni sistema de turnos.' },
        commercialActivity: { score: 13, max: 15, reason: '112 reseñas y calificación 4.8 indican flujo activo.' },
        infoQuality: { score: 8, max: 10, reason: 'Dirección, teléfono y métricas públicas completas.' },
        contactChannel: { score: 14, max: 20, reason: 'Teléfono comercial público disponible para contacto autorizado.' },
        total: 86,
        priorityTier: 'prioridad alta',
        isHeuristicNote: 'Heurística orientativa de compatibilidad comercial, no probabilidad estadística.',
      },
      assignee: 'Axel',
      estimatedValue: 380000,
      contactAuthorized: true,
      doNotContact: false,
      nextFollowUp: iso(-2),
      notes: 'Prospecto ficticio de demostración para probar generación de mensajes y flujo Kanban.',
      campaignId: 'demo-camp-1',
      isDemo: true,
      createdAt: iso(3),
      updatedAt: iso(1),
    },
    {
      id: 'demo-prospect-2',
      ownerId,
      businessName: '[DEMO] Navarro Barber Club',
      category: 'Barberías',
      city: 'Córdoba',
      province: 'Córdoba',
      country: 'Argentina',
      neighborhood: 'Nueva Córdoba',
      address: 'Av. Hipólito Yrigoyen 310 (Dato ficticio de demostración)',
      phone: '+54 9 351 555-0198',
      rating: 4.6,
      reviewCount: 78,
      digitalPresence: 'Canal principal vía WhatsApp; oportunidad para centralizar barberos y turnos.',
      source: 'Modo demostración (ficticio)',
      queriedAt: iso(4),
      status: 'Contactado',
      recommendedProductId: 'barber-agenda',
      leadScore: 81,
      confidence: 'media',
      assignee: 'Cintia',
      estimatedValue: 320000,
      contactAuthorized: true,
      doNotContact: false,
      notes: 'Contacto inicial registrado en demostración.',
      campaignId: 'demo-camp-2',
      isDemo: true,
      createdAt: iso(5),
      updatedAt: iso(2),
    },
    {
      id: 'demo-prospect-3',
      ownerId,
      businessName: '[DEMO] Consultorio Odontológico Pellegrini',
      category: 'Consultorios odontológicos',
      city: 'Buenos Aires',
      province: 'CABA',
      country: 'Argentina',
      neighborhood: 'Palermo',
      address: 'Av. Santa Fe 3420 (Dato ficticio de demostración)',
      website: 'https://ejemplo-consultorio-demo.invalid',
      phone: '+54 9 11 5555-0115',
      rating: 4.9,
      reviewCount: 45,
      digitalPresence: 'Sitio básico desactualizado; oportunidad de mejorar presencia profesional y solicitudes.',
      source: 'Modo demostración (ficticio)',
      queriedAt: iso(6),
      status: 'Reunión coordinada',
      recommendedProductId: 'patient-flow',
      leadScore: 74,
      confidence: 'media',
      assignee: 'Axel',
      estimatedValue: 450000,
      contactAuthorized: true,
      doNotContact: false,
      isDemo: true,
      createdAt: iso(7),
      updatedAt: iso(1),
    },
    {
      id: 'demo-prospect-4',
      ownerId,
      businessName: '[DEMO] TechPoint Hardware',
      category: 'Comercios de tecnología',
      city: 'Mendoza',
      province: 'Mendoza',
      country: 'Argentina',
      address: 'San Martín 1210 (Dato ficticio de demostración)',
      phone: '+54 9 261 555-0160',
      rating: 4.4,
      reviewCount: 64,
      digitalPresence: 'Vende por mostrador y mensajería; sin catálogo digital navegable.',
      source: 'Modo demostración (ficticio)',
      queriedAt: iso(9),
      status: 'Ganado',
      recommendedProductId: 'electro',
      leadScore: 84,
      confidence: 'alta',
      assignee: 'Cintia',
      estimatedValue: 650000,
      contactAuthorized: true,
      doNotContact: false,
      isDemo: true,
      createdAt: iso(12),
      updatedAt: iso(1),
    },
  ];
}

export function createDemoCampaigns(ownerId: string): Campaign[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'demo-camp-1',
      ownerId,
      name: '[DEMO] Centros de estética Rosario',
      category: 'Centros de estética',
      location: 'Rosario, Argentina',
      productId: 'beauty-store',
      goalCount: 30,
      goalDescription: 'Identificar 30 oportunidades relevantes para Beauty Store sin envíos automáticos.',
      startDate: now.slice(0, 10),
      estimatedBudget: 15,
      status: 'Activa',
      isDemo: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'demo-camp-2',
      ownerId,
      name: '[DEMO] Barberías Nueva Córdoba',
      category: 'Barberías',
      location: 'Córdoba, Argentina',
      productId: 'barber-agenda',
      goalCount: 20,
      goalDescription: 'Relevar barberías con alta calificación sin sistema de turnos.',
      startDate: now.slice(0, 10),
      estimatedBudget: 10,
      status: 'Activa',
      isDemo: true,
      createdAt: now,
      updatedAt: now,
    },
  ];
}
