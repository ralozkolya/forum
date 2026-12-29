import type { Strings } from './strings';

// Georgian nouns stay singular after a number, so the raw counts are not used.
export const ka: Strings = {
  locale: 'ka-GE',

  appName: 'ფორუმი',
  back: 'უკან',
  close: 'დახურვა',
  cancel: 'გაუქმება',
  retry: 'ხელახლა ცდა',
  refresh: 'განახლება',
  share: 'გაზიარება',
  more: 'დამატებითი მოქმედებები',
  openMenu: 'მენიუს გახსნა',
  github: 'GitHub',
  openInBrowser: 'ბრაუზერში გახსნა',
  loading: 'იტვირთება',
  showMore: 'მეტის ჩვენება',
  showLess: 'ნაკლების ჩვენება',

  errors: {
    not_found: 'ეს გვერდი არ არსებობს ან წაიშალა.',
    no_permission: 'ეს გვერდი სტუმრებისთვის დახურულია.',
    site_message: 'ფორუმმა გვერდის ნაცვლად შეტყობინება დააბრუნა.',
    blocked:
      'ფორუმი ბრაუზერის შემოწმებას ითხოვს. მის აქვე გასავლელად დააჭირეთ ღილაკს „შემოწმების გავლა“.',
    network: 'ფორუმთან დაკავშირება ვერ მოხერხდა. შეამოწმეთ ინტერნეტკავშირი.',
    http: 'ფორუმის სერვერმა შეცდომა დააბრუნა.',
    parse: 'ამ გვერდის წაკითხვა ვერ მოხერხდა. შესაძლოა, ფორუმის განლაგება შეიცვალა.',
  },
  noPermissionForMember: 'თქვენს ანგარიშს ამ გვერდზე წვდომა არ აქვს.',
  unknownError: 'რაღაც შეცდომა მოხდა.',
  stillBlocked:
    'შემოწმება გავლილია, მაგრამ ფორუმი აპს მაინც არ უშვებს. გვერდი ბრაუზერში გახსენით.',
  loadMoreFailed: 'მეტი თემის ჩატვირთვა ვერ მოხერხდა.',
  refreshFailed: 'განახლება ვერ მოხერხდა. ნაჩვენებია ბოლოს ჩატვირთული ვერსია.',
  linkFailed: 'ამ ბმულის გახსნა ვერ მოხერხდა.',

  verify: {
    action: 'შემოწმების გავლა',
    again: 'ხელახლა გავლა',
    browserNote: 'გვერდი აპის გარეთ გაიხსნება. იქ გავლილი შემოწმება აპს არ განბლოკავს.',
    title: 'ბრაუზერის შემოწმება',
    hint: 'გაიარეთ შემოწმება ქვემოთ. დასრულებისას ეს ფანჯარა თავად დაიხურება.',
    loadFailed: 'შემოწმების ჩატვირთვა ვერ მოხერხდა.',
    done: 'შემოწმება გავლილია. გვერდი ხელახლა იტვირთება.',
  },

  auth: {
    signIn: 'შესვლა',
    signOut: 'გასვლა',
    username: 'მომხმარებლის სახელი',
    password: 'პაროლი',
    showPassword: 'პაროლის ჩვენება',
    hidePassword: 'პაროლის დამალვა',
    note: 'თქვენი მომხმარებლის სახელი და პაროლი მხოლოდ forum.ge-ს ეგზავნება. აპი პაროლს არ ინახავს.',
    wrongCredentials: 'მომხმარებლის სახელი ან პაროლი არასწორია.',
    failed: 'შესვლა ვერ მოხერხდა. სცადეთ ხელახლა.',
    signedInAs: (name: string) => `შესული ხართ როგორც ${name}`,
    signedOut: 'გასული ხართ.',
    signOutFailed: 'გასვლა ვერ მოხერხდა. სცადეთ ხელახლა.',
    sessionEnded: 'სესია დასრულდა. შედით ხელახლა.',
    forgotPassword: 'დაგავიწყდათ პაროლი?',
    register: 'რეგისტრაცია',
  },

  settings: {
    title: 'პარამეტრები',
    language: 'ენა',
    dateTime: 'თარიღი და დრო',
    clock24: {
      title: '24-საათიანი დრო',
      description: 'დრო ნაჩვენებია როგორც 17:30 და არა 5:30 PM.',
    },
    relativeTimes: {
      title: 'შეფარდებითი დრო',
      description:
        'ბოლო ჩანაწერების დრო ნაჩვენებია როგორც „5 წთ წინ“ ან „გუშინ“. გამორთვისას ყოველთვის ზუსტი თარიღი და დრო ჩანს.',
    },
    timeZone: {
      title: 'სასაათო სარტყელი',
      device: 'ტელეფონის სასაათო სარტყელი',
      deviceDescription: 'დრო გადაყვანილია ამ ტელეფონზე დაყენებულ სასაათო სარტყელში.',
      forum: 'ფორუმის დრო (თბილისი)',
      forumDescription:
        'დრო ნაჩვენებია ისე, როგორც ფორუმზე: თბილისის დროით (UTC+4), თქვენი მდებარეობის მიუხედავად.',
    },
    polls: 'გამოკითხვები',
    pollResultsBeforeVoting: {
      title: 'შედეგების ჩვენება ხმის მიცემამდე',
      description:
        'ფორუმი გამოკითხვის შედეგებს წევრებს მხოლოდ ხმის მიცემის შემდეგ აჩვენებს. ჩართვისას აპი შედეგებს თქვენი ანგარიშის გარეშე ტვირთავს, ასე რომ მათ ნახვას ხმის მიცემამდეც შეძლებთ.',
    },
    privacy: 'კონფიდენციალურობა',
    facebookDirectPlay: {
      title: 'Facebook-ის ვიდეოების ერთი შეხებით დაკვრა',
      description:
        'Facebook-ის ფლეერი პირდაპირ იტვირთება, რაც Facebook-ს ამ აპში ქუქი-ფაილების შენახვის საშუალებას აძლევს. გამორთვისას ფლეერი იზოლირებულია: ქუქი-ფაილებს ვერ ინახავს და დასაკვრელად მეორე შეხება სჭირდება.',
    },
    autoExpandTweets: {
      title: 'ტვიტების ავტომატურად ჩვენება',
      description:
        'ტვიტები გვერდთან ერთად იტვირთება, რის გამოც თემაში არსებული ყოველი ტვიტისთვის Twitter-თან კავშირი მყარდება. გამორთვისას ტვიტი მხოლოდ შეხების შემდეგ იტვირთება.',
    },
    autoExpandTiktok: {
      title: 'TikTok-ის ვიდეოების ავტომატურად ჩვენება',
      description:
        'TikTok-ის ფლეერი გვერდთან ერთად იტვირთება, რის გამოც თემაში არსებული ყოველი TikTok-ვიდეოსთვის TikTok-თან კავშირი მყარდება. გამორთვისას ვიდეო მხოლოდ შეხების შემდეგ იტვირთება.',
    },
  },

  home: {
    empty: 'საჩვენებელი ფორუმები არ არის.',
    topics: (count: string) => `${count} თემა`,
    posts: (count: string) => `${count} პოსტი`,
    redirect: 'ბმული',
    openLastTopic: (title: string) => `თემის გახსნა: ${title}`,
  },

  forum: {
    title: 'ფორუმი',
    subforums: 'ქვეფორუმები',
    pinned: 'მიმაგრებული',
    topics: 'თემები',
    empty: 'ამ ფორუმში თემები არ არის.',
    sort: 'თემების დალაგება',
    lastPage: (page: number) => `ბოლო გვერდის გახსნა (${page})`,
    replies: (count: string) => `${count} პასუხი`,
    views: (count: string) => `${count} ნახვა`,
    startedBy: (name: string) => `ავტორი: ${name}`,
    status: {
      pinned: 'მიმაგრებული',
      locked: 'დახურული',
      poll: 'გამოკითხვა',
      moved: 'გადატანილი',
    },
    sortKeys: {
      last_post: 'ბოლო პოსტი',
      title: 'სათაური',
      starter_name: 'თემის ავტორი',
      posts: 'პასუხები',
      views: 'ნახვები',
      start_date: 'დაწყების თარიღი',
      last_poster_name: 'ბოლო პოსტის ავტორი',
    },
    ascending: 'ზრდადობით',
    descending: 'კლებადობით',
  },

  category: {
    title: 'კატეგორია',
  },

  topic: {
    title: 'თემა',
    empty: 'ამ გვერდზე პოსტები არ არის.',
    postNumber: (number: number) => `#${number}`,
    edited: (by: string, date: string | null) =>
      date ? `ბოლო ცვლილება: ${by} · ${date}` : `ბოლო ცვლილება: ${by}`,
    votes: (count: string) => `${count} ხმა`,
    totalVotes: (count: string) => `სულ ხმები: ${count}`,
    vote: 'ხმის მიცემა',
    voted: 'თქვენი ხმა მიღებულია.',
    voteFailed: 'ხმის მიცემა ვერ მოხერხდა. სცადეთ ხელახლა.',
    nullVote: 'შედეგების ნახვა ხმის მიცემის გარეშე',
    nullVoteConfirmTitle: 'უარს ამბობთ ხმის მიცემაზე?',
    nullVoteConfirmBody:
      'ფორუმი შედეგებს გაჩვენებთ, მაგრამ ამ გამოკითხვაში ხმის მიცემას ვეღარ შეძლებთ. ამ მოქმედების გაუქმება შეუძლებელია.',
    nullVoteConfirm: 'ხმაზე უარის თქმა',
    nullVoteFailed: 'მოთხოვნა ვერ შესრულდა. სცადეთ ხელახლა.',
    signInToVote: 'ხმის მისაცემად შედით',
    resultsAfterVoting: 'შედეგები ხმის მიცემის შემდეგ გამოჩნდება.',
    resultsFailed: 'შედეგების ჩატვირთვა ვერ მოხერხდა.',
    postActions: (number: number) => `მოქმედებები პოსტისთვის ${number}`,
  },

  moderation: {
    ignore: 'იგნორირება',
    stopIgnoring: 'იგნორირების გაუქმება',
    ignoredMembers: 'იგნორირებული მომხმარებლები',
    noIgnoredMembers: 'არავის აიგნორებთ.',
    ignoreConfirmTitle: 'დავაიგნოროთ ეს მომხმარებელი?',
    ignoreConfirmBody: (name: string) =>
      `მომხმარებლის ${name} პოსტები თემებში დაიმალება. მათ ნახვას ერთი შეხებით შეძლებთ, იგნორირების გაუქმება კი ნებისმიერ დროს შეგიძლიათ.`,
    ignoreConfirm: 'იგნორირება',
    ignored: (name: string) => `${name} იგნორირებულია.`,
    unignored: (name: string) => `${name} აღარ არის იგნორირებული.`,
    ignoreFailed: 'ცვლილების შენახვა ვერ მოხერხდა. სცადეთ ხელახლა.',
    hiddenPost: 'ამ მომხმარებელს აიგნორებთ. მისი პოსტების ამ გვერდზე სანახავად შეეხეთ.',
    report: 'რეპორტი',
    reportTitle: 'რეპორტი',
    reportMessage: 'შეტყობინება მოდერატორებისთვის',
    send: 'გაგზავნა',
    reportSent: 'რეპორტი გაიგზავნა.',
    reportFailed: 'რეპორტის გაგზავნა ვერ მოხერხდა. სცადეთ ხელახლა.',
  },

  profile: {
    title: 'პროფილი',
    notFound: 'პროფილი ვერ მოიძებნა.',
    activity: 'აქტიურობა',
    information: 'ინფორმაცია',
    contact: 'კომუნიკაცია',
    signature: 'ხელმოწერა',
    posts: 'პოსტები',
    postsPerDay: 'პოსტი დღეში',
    joined: 'რეგისტრაციის თარიღი',
    lastPost: 'ბოლო პოსტი',
    mostActiveIn: 'ყველაზე აქტიური',
    status: 'სტატუსი',
    online: 'შემოსულია',
    offline: 'შემოსული არ არის',
    website: 'ვებგვერდი',
    birthday: 'დაბადების თარიღი',
    location: 'ადგილმდებარეობა',
    interests: 'ინტერესები',
    gender: 'სქესი',
    male: 'მამრობითი',
    female: 'მდედრობითი',
  },

  pager: {
    first: 'პირველი გვერდი',
    previous: 'წინა გვერდი',
    next: 'შემდეგი გვერდი',
    last: 'ბოლო გვერდი',
    page: (page: number, total: number) => `გვერდი ${page} / ${total}`,
    jumpTitle: 'გვერდზე გადასვლა',
    jumpLabel: (total: number) => `გვერდი (1–${total})`,
    jumpError: (total: number) => `შეიყვანეთ რიცხვი 1-დან ${total}-მდე`,
    go: 'გადასვლა',
  },

  body: {
    spoiler: 'სპოილერი',
    quote: 'ციტატა',
    image: 'სურათი',
    imageFailed: 'სურათი ვერ ჩაიტვირთა. გასახსნელად შეეხეთ.',
    playVideo: 'ვიდეოს დაკვრა',
    showVideo: 'ვიდეოს ჩვენება',
    hideVideo: 'ვიდეოს დამალვა',
    videoFailed: 'ამ ვიდეოს აქ დაკვრა ვერ მოხერხდა.',
    showTweet: 'ტვიტის ჩვენება',
    hideTweet: 'ტვიტის დამალვა',
    tweetFailed: 'ამ ტვიტის აქ ჩვენება ვერ მოხერხდა.',
    openEmbed: (host: string) => `გახსნა: ${host}`,
  },

  time: {
    justNow: 'ახლახან',
    minutes: (count: number) => `${count} წთ წინ`,
    hours: (count: number) => `${count} სთ წინ`,
    yesterday: 'გუშინ',
    am: 'AM',
    pm: 'PM',
  },
};
