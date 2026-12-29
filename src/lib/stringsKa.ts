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
    postActions: (number: number) => `მოქმედებები პოსტისთვის ${number}`,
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
