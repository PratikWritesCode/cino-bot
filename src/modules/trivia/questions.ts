import { randomInt } from "node:crypto";

// Title, director (movies only), performer, role, plot clue.
const movies = `Inception|Christopher Nolan|Leonardo DiCaprio|Dom Cobb|a team tries to plant an idea inside a sleeping heir's mind
Arrival|Denis Villeneuve|Amy Adams|Louise Banks|a linguist deciphers circular writing from visitors called heptapods
The Truman Show|Peter Weir|Jim Carrey|Truman Burbank|a falling studio light gives a man a clue that his hometown is a set
The Matrix|The Wachowskis|Keanu Reeves|Neo|a hacker follows a white rabbit and learns the truth about a simulated world
Jurassic Park|Steven Spielberg|Sam Neill|Alan Grant|a power failure turns a dinosaur park tour on Isla Nublar into a fight for survival
Titanic (1997)|James Cameron|Kate Winslet|Rose DeWitt Bukater|a treasure hunter searching for the Heart of the Ocean hears a survivor's love story
The Grand Budapest Hotel|Wes Anderson|Ralph Fiennes|Gustave H.|a concierge and a lobby boy get caught up in a dispute over the painting Boy with Apple
Parasite (2019)|Bong Joon Ho|Song Kang-ho|Kim Ki-taek|members of the Kim family secretly take jobs in the same wealthy household
Spirited Away|Hayao Miyazaki|Rumi Hiiragi|Chihiro (original Japanese voice)|a girl works in a bathhouse for spirits after her parents turn into pigs
Pulp Fiction|Quentin Tarantino|Uma Thurman|Mia Wallace|two hitmen retrieve a glowing briefcase for Marsellus Wallace
Goodfellas|Martin Scorsese|Ray Liotta|Henry Hill|a mob associate narrates his rise from running errands in Brooklyn to entering witness protection
The Godfather|Francis Ford Coppola|Marlon Brando|Vito Corleone|a crime boss hears requests on his daughter's wedding day before an attack changes his family's future
The Shawshank Redemption|Frank Darabont|Tim Robbins|Andy Dufresne|a banker helps prison staff with taxes while hiding a tunnel behind posters
Fight Club|David Fincher|Brad Pitt|Tyler Durden|an insomniac and a soap salesman organize underground fights
Back to the Future|Robert Zemeckis|Michael J. Fox|Marty McFly|a teenager accidentally interferes with his parents' first meeting in 1955
Alien (1979)|Ridley Scott|Sigourney Weaver|Ellen Ripley|the crew of the Nostromo investigates a signal and brings back a deadly stowaway
Pan's Labyrinth|Guillermo del Toro|Ivana Baquero|Ofelia|a faun gives a young girl three tasks in postwar Spain
Get Out|Jordan Peele|Daniel Kaluuya|Chris Washington|a photographer's visit to his girlfriend's parents leads him to the Sunken Place
La La Land|Damien Chazelle|Emma Stone|Mia Dolan|an aspiring actress falls for a pianist who dreams of opening his own jazz club
The Lord of the Rings: The Fellowship of the Ring|Peter Jackson|Elijah Wood|Frodo Baggins|nine companions set out from Rivendell to destroy a powerful artifact
The Wizard of Oz (1939)|Victor Fleming|Judy Garland|Dorothy Gale|a Kansas girl follows a yellow brick road to the Emerald City
The Shining (1980)|Stanley Kubrick|Jack Nicholson|Jack Torrance|a writer takes a winter caretaker job at the isolated Overlook Hotel
Everything Everywhere All at Once|Daniel Kwan and Daniel Scheinert|Michelle Yeoh|Evelyn Wang|a laundromat owner facing a tax audit encounters alternate versions of herself
Barbie (2023)|Greta Gerwig|Ryan Gosling|Ken|a doll's feet go flat and she travels to Los Angeles to find the human playing with her
The Silence of the Lambs|Jonathan Demme|Jodie Foster|Clarice Starling|an FBI trainee interviews an imprisoned psychiatrist to catch Buffalo Bill
Mad Max: Fury Road|George Miller|Charlize Theron|Imperator Furiosa|a war rig carries five women away from the Citadel in search of the Green Place
The Dark Knight|Christopher Nolan|Heath Ledger|the Joker|two ferries in Gotham are each given the power to blow up the other
Interstellar|Christopher Nolan|Matthew McConaughey|Cooper|a team travels through a wormhole near Saturn to find a home for humanity
Blade Runner 2049|Denis Villeneuve|Ryan Gosling|Officer K|a replicant officer discovers bones that suggest a replicant once gave birth
Dune (2021)|Denis Villeneuve|Timothée Chalamet|Paul Atreides|House Atreides takes control of spice production on Arrakis
The Social Network|David Fincher|Jesse Eisenberg|Mark Zuckerberg|a Harvard student launches a social site and later faces lawsuits over its origins
The Devil Wears Prada|David Frankel|Meryl Streep|Miranda Priestly|a young journalist gets a demanding assistant job at Runway magazine
The Princess Bride|Rob Reiner|Cary Elwes|Westley|a grandfather reads a tale of a farm boy, a princess and the Dread Pirate Roberts
Rocky (1976)|John G. Avildsen|Sylvester Stallone|Rocky Balboa|a Philadelphia boxer gets a surprise shot at Apollo Creed's title
Gladiator (2000)|Ridley Scott|Russell Crowe|Maximus|a betrayed Roman general fights his way back to Rome through the arena
WALL-E|Andrew Stanton|Ben Burtt|the title robot (voice)|a trash-compacting robot finds a plant on an abandoned Earth
Toy Story (1995)|John Lasseter|Tom Hanks|Woody (voice)|a cowboy doll feels threatened when Andy gets a space ranger for his birthday
Ratatouille|Brad Bird|Patton Oswalt|Remy (voice)|a rat controls a Paris kitchen worker by pulling his hair
Up (2009)|Pete Docter|Ed Asner|Carl Fredricksen (voice)|an elderly man lifts his house with balloons and discovers a young stowaway
The Lion King (1994)|Roger Allers and Rob Minkoff|James Earl Jones|Mufasa (voice)|an exiled lion prince returns to challenge his uncle Scar
The Dark Knight Rises|Christopher Nolan|Tom Hardy|Bane|a masked revolutionary cuts Gotham off from the outside world and traps its police underground
Whiplash (2014)|Damien Chazelle|J. K. Simmons|Terence Fletcher|a jazz drummer struggles to meet a conductor's punishing demands at Shaffer Conservatory
The Prestige|Christopher Nolan|Hugh Jackman|Robert Angier|two rival magicians compete to perfect the Transported Man illusion
The Departed|Martin Scorsese|Matt Damon|Colin Sullivan|a mole in the Massachusetts State Police and a cop inside a gang try to expose one another
The Terminator (1984)|James Cameron|Linda Hamilton|Sarah Connor|a cyborg travels from 2029 to kill a waitress before her son is born
Jaws (1975)|Steven Spielberg|Roy Scheider|Martin Brody|the police chief of Amity Island tries to close the beaches after a deadly attack
3 Idiots|Rajkumar Hirani|Aamir Khan|Rancho|two engineering graduates set out to find their missing friend after a wager with Chatur
Lagaan|Ashutosh Gowariker|Aamir Khan|Bhuvan|villagers challenge British officers to a cricket match to escape a tax burden
Dilwale Dulhania Le Jayenge|Aditya Chopra|Kajol|Simran|two young Londoners meet on a European trip before an arranged wedding in Punjab
Zindagi Na Milegi Dobara|Zoya Akhtar|Hrithik Roshan|Arjun|three friends take a road trip through Spain and each chooses an adventure sport
Gully Boy|Zoya Akhtar|Ranveer Singh|Murad|a young man from Dharavi finds his voice in Mumbai's rap scene
Dangal|Nitesh Tiwari|Aamir Khan|Mahavir Singh Phogat|a former wrestler trains his daughters Geeta and Babita to compete
Queen (2013)|Vikas Bahl|Kangana Ranaut|Rani|a woman goes on her European honeymoon alone after her fiancé calls off the wedding
Andhadhun|Sriram Raghavan|Ayushmann Khurrana|Akash|a pianist pretending to be blind encounters a murder scene during a private performance
Kahaani (2012)|Sujoy Ghosh|Vidya Balan|Vidya Bagchi|a woman searches for her missing husband in Kolkata during Durga Puja
RRR|S. S. Rajamouli|N. T. Rama Rao Jr.|Komaram Bheem|two men rescue a child from a railway accident and become friends in colonial India
Baahubali: The Beginning|S. S. Rajamouli|Prabhas|Shivudu|a young man climbs a towering waterfall and discovers his connection to Mahishmati
Drishyam (2013)|Jeethu Joseph|Mohanlal|Georgekutty|a cable TV operator in Kerala builds an elaborate alibi to protect his family
Kumbalangi Nights|Madhu C. Narayanan|Fahadh Faasil|Shammi|four brothers living in a fishing village confront their strained relationships as Bobby falls for Baby
Jab We Met|Imtiaz Ali|Kareena Kapoor|Geet|a dejected businessman meets a talkative woman on a train and helps her reach Bathinda
Swades|Ashutosh Gowariker|Shah Rukh Khan|Mohan Bhargava|a NASA employee returns to India to find his childhood nanny and helps a village generate electricity
The Lunchbox|Ritesh Batra|Irrfan Khan|Saajan Fernandes|a delivery mix-up in Mumbai leads two strangers to exchange letters through meals
PK (2014)|Rajkumar Hirani|Aamir Khan|the visiting alien|a visitor from another planet loses his remote control and questions religious customs
Chak De! India|Shimit Amin|Shah Rukh Khan|Kabir Khan|a disgraced former player coaches India's women's hockey team`.split("\n").map(row => row.split("|") as [string, string, string, string, string]);
const shows = `Friends|Jennifer Aniston|Rachel Green|six New Yorkers regularly meet at Central Perk
Breaking Bad|Bryan Cranston|Walter White|a chemistry teacher and a former student cook meth in an RV
Better Call Saul|Bob Odenkirk|Jimmy McGill|a struggling Albuquerque lawyer transforms into a flamboyant criminal attorney
The Office (US)|Steve Carell|Michael Scott|a documentary crew follows the Scranton branch of Dunder Mifflin
Parks and Recreation|Amy Poehler|Leslie Knope|a Pawnee public servant tries to turn a dangerous pit into a park
Brooklyn Nine-Nine|Andy Samberg|Jake Peralta|a group of detectives in New York competes in elaborate Halloween heists
The Good Place|Kristen Bell|Eleanor Shellstrop|a woman suspects she was admitted to a heavenly neighborhood by mistake
Modern Family|Sofía Vergara|Gloria Pritchett|a mockumentary follows the Pritchett, Dunphy and Tucker households
How I Met Your Mother|Neil Patrick Harris|Barney Stinson|an architect tells his children a long story about his search for love in New York
The Big Bang Theory|Jim Parsons|Sheldon Cooper|two physicists live across the hall from an aspiring actress named Penny
Seinfeld|Julia Louis-Dreyfus|Elaine Benes|a comedian and his friends George, Elaine and Kramer often eat at Monk's Café
Schitt's Creek|Catherine O'Hara|Moira Rose|a wealthy family loses its fortune and moves to a town bought as a joke
Community|Joel McHale|Jeff Winger|a fake lawyer starts a Spanish study group at Greendale
Ted Lasso|Hannah Waddingham|Rebecca Welton|an American football coach takes charge of AFC Richmond
Fleabag|Phoebe Waller-Bridge|the title character|a London café owner breaks the fourth wall and falls for a priest
The Bear|Jeremy Allen White|Carmy Berzatto|a fine dining chef takes over his late brother's sandwich shop in Chicago
Succession|Brian Cox|Logan Roy|siblings compete for control of Waystar Royco
Mad Men|Jon Hamm|Don Draper|advertising executives sell the American dream at Sterling Cooper
The Sopranos|James Gandolfini|Tony Soprano|a New Jersey mob boss seeks therapy from Dr. Melfi
The Wire|Idris Elba|Stringer Bell|a Baltimore police detail uses wiretaps to investigate the Barksdale organization
Sherlock (BBC)|Martin Freeman|John Watson|a former army doctor shares a modern London flat with a consulting detective at 221B
House|Hugh Laurie|Gregory House|a brilliant diagnostician leads a team at Princeton-Plainsboro Teaching Hospital
Grey's Anatomy|Sandra Oh|Cristina Yang|a group of surgical interns begins training at Seattle Grace Hospital
Suits|Gabriel Macht|Harvey Specter|a college dropout with a photographic memory joins a law firm without a law degree
Prison Break|Wentworth Miller|Michael Scofield|an engineer gets himself sent to Fox River with escape plans tattooed on his body
Dexter|Michael C. Hall|Dexter Morgan|a Miami blood spatter analyst leads a secret life as a serial killer
Peaky Blinders|Cillian Murphy|Tommy Shelby|the Shelby family runs a betting operation in Birmingham after World War I
Stranger Things|Millie Bobby Brown|Eleven|a boy disappears in Hawkins and his friends uncover the Upside Down
Dark|Louis Hofmann|teenage Jonas Kahnwald|a cave connects different decades in the German town of Winden
Severance|Adam Scott|Mark Scout|employees of Lumon have separate memories for work and home
Lost|Evangeline Lilly|Kate Austen|survivors of Oceanic Flight 815 discover a mysterious hatch
The Last of Us|Bella Ramsey|Ellie|a smuggler escorts an immune teenager across a country devastated by a fungal outbreak
The Walking Dead|Andrew Lincoln|Rick Grimes|a sheriff's deputy wakes from a coma to a world overrun by walkers
Game of Thrones|Emilia Clarke|Daenerys Targaryen|the Stark and Lannister families clash while a threat grows beyond the Wall
House of the Dragon|Matt Smith|Daemon Targaryen|a dispute over Viserys I's succession divides the Targaryens into Blacks and Greens
The Witcher|Henry Cavill|Geralt of Rivia in season one|a monster hunter bound by the Law of Surprise seeks Princess Ciri
The Mandalorian|Pedro Pascal|Din Djarin|a bounty hunter in beskar armor takes a child named Grogu under his protection
Loki|Owen Wilson|Mobius|the Time Variance Authority recruits a variant of the god of mischief
WandaVision|Elizabeth Olsen|Wanda Maximoff|two superheroes live through changing sitcom eras in Westview
The Boys|Antony Starr|Homelander|a group led by Billy Butcher takes on superheroes employed by Vought
Wednesday|Jenna Ortega|Wednesday Addams|a student at Nevermore Academy investigates a creature attacking Jericho
The Queen's Gambit|Anya Taylor-Joy|Beth Harmon|an orphan learns chess from a janitor and rises through international tournaments
The Crown|Claire Foy|Elizabeth II in the first season|a historical drama follows Elizabeth II from her wedding through decades on the British throne
Squid Game|Lee Jung-jae|Seong Gi-hun|Player 456 enters a deadly competition based on children's games
Money Heist|Álvaro Morte|the Professor|robbers with city aliases take over the Royal Mint of Spain
Narcos|Wagner Moura|Pablo Escobar|DEA agents Murphy and Peña pursue the Medellín cartel
Mr. Robot|Rami Malek|Elliot Alderson|a cybersecurity engineer joins fsociety in a plot against E Corp
The X-Files|Gillian Anderson|Dana Scully|two FBI agents investigate paranormal cases while one searches for his missing sister Samantha
Twin Peaks|Kyle MacLachlan|Dale Cooper|an FBI agent investigates the death of Laura Palmer in a logging town
The Penguin|Colin Farrell|Oz Cobb|a Gotham gangster exploits the power vacuum left by Carmine Falcone's death
Chernobyl (2019)|Jared Harris|Valery Legasov|scientists and officials confront the aftermath of the 1986 explosion at reactor four
True Detective|Matthew McConaughey|Rust Cohle|the first season follows Louisiana detectives investigating a murder linked to the Yellow King
The Simpsons|Dan Castellaneta|Homer Simpson (original English voice)|a nuclear plant employee lives with his family at 742 Evergreen Terrace
BoJack Horseman|Will Arnett|the title character (voice)|a former star of Horsin' Around hires a ghostwriter for his memoir
Avatar: The Last Airbender (2005)|Zach Tyler Eisen|Aang (original English voice)|two siblings find the last surviving airbender frozen in an iceberg
Arcane|Hailee Steinfeld|Vi (English voice)|two sisters grow up on opposite sides of a conflict between Piltover and Zaun
Panchayat|Jitendra Kumar|Abhishek Tripathi|an engineering graduate takes a job as secretary in the village of Phulera
The Family Man|Manoj Bajpayee|Srikant Tiwari|a Mumbai intelligence officer balances family life with his work for TASC
Mirzapur|Pankaj Tripathi|Kaleen Bhaiya|a carpet exporter controls a criminal empire and brothers Guddu and Bablu enter his orbit
Sacred Games|Saif Ali Khan|Sartaj Singh|a Mumbai police officer receives a warning from Ganesh Gaitonde about a disaster in 25 days
Kota Factory|Jitendra Kumar|Jeetu Bhaiya|a teenager named Vaibhav moves to Rajasthan to prepare for the IIT entrance exam
Scam 1992|Pratik Gandhi|Harshad Mehta|a financial journalist uncovers a securities scandal involving the Big Bull of Dalal Street
Delhi Crime|Shefali Shah|Vartika Chaturvedi|a police team led by DCP Vartika investigates a 2012 attack on a bus in Delhi
Farzi|Shahid Kapoor|Sunny|an artist turns his grandfather's printing press into a counterfeiting operation`.split("\n").map(row => row.split("|") as [string, string, string, string]);

// Prompt, correct answer, three alternatives, in the same order as the shows.
const details = `What instrument does Phoebe usually play at Central Perk in Friends?|Guitar|Violin|Banjo|Ukulele
Which alias does Walter White use in Breaking Bad?|Heisenberg|Oppenheimer|Planck|Schrödinger
What is the name of Jimmy's older brother in Better Call Saul?|Chuck|Howard|Cliff|Rich
What does Dwight grow on his farm in The Office (US)?|Beets|Carrots|Potatoes|Pumpkins
Which breakfast food does Leslie love at JJ's Diner in Parks and Recreation?|Waffles|Pancakes|French toast|Bagels
What is Captain Holt's dog called in Brooklyn Nine-Nine?|Cheddar|Gouda|Pepper|Biscuit
What subject does Chidi teach in The Good Place?|Moral philosophy|Art history|Astrophysics|Political science
What does Phil Dunphy sell for a living in Modern Family?|Real estate|Cars|Closets|Insurance
What color is the umbrella associated with the mother in How I Met Your Mother?|Yellow|Red|Blue|Green
Which character works as an aerospace engineer in The Big Bang Theory?|Howard|Raj|Leonard|Sheldon
What fictional holiday does George's family celebrate in Seinfeld?|Festivus|Chrismukkah|Life Day|Slapsgiving
What is the name of David's store in Schitt's Creek?|Rose Apothecary|Rose Emporium|Rose Mercantile|The Rose Room
What is Greendale's mascot in Community?|The Human Being|The Bulldog|The Pelican|The Badger
What does Ted bring Rebecca each morning in Ted Lasso?|Biscuits|Tea|Muffins|Scones
Which animal inspires the décor of the café in Fleabag?|Guinea pig|Hamster|Rabbit|Hedgehog
What nickname does Carmy use for Richie in The Bear?|Cousin|Uncle|Brother|Chef Dad
Who is the eldest of Logan Roy's children in Succession?|Connor|Kendall|Roman|Shiv
What was Don Draper's original name in Mad Men?|Dick Whitman|Roger Sterling|Lane Pryce|Pete Campbell
What animals settle in Tony's swimming pool in the pilot of The Sopranos?|Ducks|Geese|Swans|Turtles
What becomes a central setting in the second season of The Wire?|The docks|A hospital|An airport|A university
What is the first name of Sherlock's older brother in the BBC series?|Mycroft|Greg|James|Charles
Which instrument does Dr. House often play in his apartment?|Piano|Cello|Trumpet|Clarinet
What nickname does Derek Shepherd get in Grey's Anatomy?|McDreamy|McSteamy|McLucky|McPerfect
Who is Harvey's longtime legal secretary in Suits?|Donna Paulsen|Rachel Zane|Jessica Pearson|Katrina Bennett
Which brother is on death row at the start of Prison Break?|Lincoln Burrows|Michael Scofield|Fernando Sucre|Theodore Bagwell
What does Dexter keep as trophies in his first seasons?|Blood slides|Watches|Photographs|Keys
What is the name of the pub frequented by the Shelbys in Peaky Blinders?|The Garrison|The Crown|The Red Lion|The Anchor
Which snack is Eleven especially fond of in Stranger Things?|Eggo waffles|Twinkies|Pop-Tarts|Oreos
How many years separate the main time periods connected by the caves in Dark?|33|12|21|50
What department does Mark work in on the severed floor in Severance?|Macrodata Refinement|Optics and Design|Wellness|Security
Where was Oceanic Flight 815 headed when it crashed in Lost?|Los Angeles|New York|London|Sydney
What is the name of the resistance group seeking a cure in The Last of Us?|Fireflies|Ravens|Wolves|Sparrows
What weapon is Daryl Dixon best known for in The Walking Dead?|Crossbow|Katana|Baseball bat|Revolver
What is the name of Arya Stark's sword in Game of Thrones?|Needle|Ice|Longclaw|Oathkeeper
Which dragon does Daemon ride in House of the Dragon?|Caraxes|Syrax|Vhagar|Meleys
What name does Geralt give his horses in The Witcher?|Roach|Shadowfax|Brego|Bucephalus
What is the name of Din Djarin's original ship in The Mandalorian?|Razor Crest|Ghost|Slave I|Millennium Falcon
What vehicle fascinates Mobius in Loki?|Jet ski|Motorcycle|Helicopter|Snowmobile
What are Wanda and Vision's twins called in WandaVision?|Billy and Tommy|Pietro and Erik|Steve and Bucky|Sam and Scott
What substance gives most superheroes their powers in The Boys?|Compound V|Extremis|Temp X|Velocity 9
What instrument does Wednesday play on the balcony at Nevermore?|Cello|Violin|Harp|Flute
Where does Beth face Borgov in the final tournament of The Queen's Gambit?|Moscow|Paris|London|Mexico City
Who plays Prince Philip in the first season of The Crown?|Matt Smith|Tobias Menzies|Jonathan Pryce|Josh O'Connor
Which game opens the competition in season one of Squid Game?|Red Light, Green Light|Tug of war|Marbles|Glass bridge
Whose face is depicted on the masks worn in Money Heist?|Salvador Dalí|Pablo Picasso|Francisco Goya|Antoni Gaudí
Which cartel becomes the main focus of the third season of Narcos?|Cali|Medellín|Sinaloa|Gulf
What is the name of Elliot's cybersecurity employer at the start of Mr. Robot?|Allsafe|E Corp|Dunder Mifflin|Lumon
What is Mulder's first name in The X-Files?|Fox|Walter|Alex|John
Which pie does Dale Cooper famously enjoy in Twin Peaks?|Cherry|Apple|Pecan|Key lime
Which young man becomes Oz's driver in The Penguin?|Victor Aguilar|Alberto Falcone|Sal Maroni|Johnny Viti
Which town is evacuated near the power plant in the miniseries Chernobyl?|Pripyat|Minsk|Kyiv|Moscow
Who is Rust Cohle's detective partner in season one of True Detective?|Marty Hart|Ray Velcoro|Wayne Hays|Roland West
Which instrument is Lisa Simpson best known for playing?|Saxophone|Oboe|Trumpet|Trombone
Who writes BoJack's memoir in BoJack Horseman?|Diane Nguyen|Princess Carolyn|Todd Chavez|Mr. Peanutbutter
Which element does Toph teach Aang to bend?|Earth|Water|Fire|Air
What was Jinx called as a child in Arcane?|Powder|Caitlyn|Mel|Sevika
Which vegetable is the election symbol associated with Pradhan Ji in Panchayat?|Bottle gourd|Pumpkin|Potato|Okra
Who is Srikant's close colleague played by Sharib Hashmi in The Family Man?|JK Talpade|Moosa Rahman|Sajid|Sameer
What is Kaleen Bhaiya's first name in Mirzapur?|Akhandanand|Govind|Sharad|Ramakanth
Which actor plays Ganesh Gaitonde in Sacred Games?|Nawazuddin Siddiqui|Pankaj Tripathi|Saif Ali Khan|Ranvir Shorey
What visual style is used for most of Kota Factory?|Black and white|Sepia|Stop motion|Watercolor animation
Which journalist does Shreya Dhanwanthary portray in Scam 1992?|Sucheta Dalal|Barkha Dutt|Nidhi Razdan|Faye D'Souza
What rank does Vartika Chaturvedi hold in season one of Delhi Crime?|Deputy Commissioner of Police|Sub-inspector|Constable|Assistant Sub-inspector
Who plays the officer Michael Vedanayagam in Farzi?|Vijay Sethupathi|Shahid Kapoor|Kay Kay Menon|Bhuvan Arora`.split("\n").map(row => row.split("|") as [string, string, string, string, string]);

export function promptKey(prompt: string) {
  return prompt.replaceAll("\\n", " ").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
}

function question(questionId: string, prompt: string, answer: string, pool: string[]) {
  return { questionId, promptKey: promptKey(prompt), prompt, answer, pool };
}

const movieTitles = movies.map(row => row[0]);
const directors = movies.map(row => row[1]);
const filmCast = movies.map(row => row[2]);
const showTitles = shows.map(row => row[0]);
const showCast = shows.map(row => row[1]);

// Offset the categories so clues about the same title are weeks apart.
const questions = movies.flatMap(([film, , , , clue], index) => {
  const [series, performer, character] = shows[index]!;
  const [otherFilm, , otherActor, otherRole] = movies[(index + 21) % movies.length]!;
  const [thirdFilm, thirdDirector] = movies[(index + 43) % movies.length]!;
  const [otherSeries, , , otherPlot] = shows[(index + 21) % shows.length]!;
  const [prompt, answer, ...alternatives] = details[(index + 43) % details.length]!;
  return [
    question(`film-plot:${film}`, `In which film does this happen?\n${clue[0]!.toUpperCase() + clue.slice(1)}.`, film, movieTitles),
    question(`tv-cast:${series}:${character}`, `Who plays ${character} in ${series}?`, performer, showCast),
    question(`film-cast:${otherFilm}:${otherRole}`, `Who plays ${otherRole} in ${otherFilm}?`, otherActor, filmCast),
    question(`tv-plot:${otherSeries}`, `Which series fits this description?\n${otherPlot[0]!.toUpperCase() + otherPlot.slice(1)}.`, otherSeries, showTitles),
    question(`director:${thirdFilm}`, `Who directed ${thirdFilm}?`, thirdDirector, directors),
    question(`detail:${promptKey(prompt)}`, prompt, answer, alternatives),
  ];
});

export function dailyQuestion(usedIds: Set<string>, usedPrompts: Set<string>) {
  const next = questions.find(q => !usedIds.has(q.questionId) && !usedPrompts.has(q.promptKey));
  if (!next) return;
  return withChoices(next);
}

function withChoices(next: ReturnType<typeof question>) {
  const { prompt, answer, pool } = next;
  const candidates = [...new Set(pool)].filter(value => value !== answer);
  const choices = [answer];
  while (choices.length < 4) choices.push(candidates.splice(randomInt(candidates.length), 1)[0]!);
  const correct = randomInt(4);
  choices[0] = choices[correct]!;
  choices[correct] = answer;
  return { questionId: next.questionId, promptKey: next.promptKey, prompt, choices, correct };
}

// Each group supplies four clues and four alternatives, separate from the daily bank.
const onDemand = `Which film features this fictional location?
Black Panther|Wakanda
The Hunger Games|Panem
Avatar|Pandora, home of the Na’vi
The Princess Diaries|Genovia

Which animated film features this character?
Finding Nemo|Dory
Monsters, Inc.|Mike Wazowski
Inside Out|Bing Bong
Coco|Héctor Rivera

Which sitcom features this workplace?
Friends|Central Perk
The Office (US)|Dunder Mifflin
Parks and Recreation|Pawnee City Hall
Brooklyn Nine-Nine|The 99th Precinct

Which film won the Oscar for Best Picture at this ceremony?
Everything Everywhere All at Once|2023
Oppenheimer|2024
CODA|2022
Nomadland|2021

Which filmmaker directed this movie?
Greta Gerwig|Lady Bird
Sofia Coppola|Lost in Translation
Kathryn Bigelow|The Hurt Locker
Chloé Zhao|Nomadland

Which movie features this song?
Frozen|Let It Go
Encanto|We Don’t Talk About Bruno
Moana|How Far I’ll Go
Tangled|I See the Light

Which actor played this Marvel character?
Chris Evans|Steve Rogers
Chris Hemsworth|Thor
Chris Pratt|Peter Quill
Tom Hiddleston|Loki

Which film features this school?
Mean Girls (2004)|North Shore High
High School Musical|East High
Grease|Rydell High
Dead Poets Society|Welton Academy

Which Indian movie features this song?
Dil Se..|Chaiyya Chaiyya
3 Idiots|All Izz Well
Jab We Met|Mauja Hi Mauja
Om Shanti Om|Dard-e-Disco

Which actor played this Hindi film character?
Shah Rukh Khan|Rahul in Kuch Kuch Hota Hai
Aamir Khan|Ram Shankar Nikumbh in Taare Zameen Par
Hrithik Roshan|Rohit Mehra in Koi... Mil Gaya
Salman Khan|Chulbul Pandey in Dabangg

Which series features this fictional business?
Breaking Bad|Los Pollos Hermanos
Succession|Waystar Royco
Severance|Lumon Industries
The Boys|Vought International

Which fantasy series features this location?
Game of Thrones|Winterfell
The Witcher|Kaer Morhen
The Lord of the Rings: The Rings of Power|Númenor
The Wheel of Time|Tar Valon

Which character owns this pet or companion?
Harry Potter|Hedwig
Ron Weasley|Scabbers
Hermione Granger|Crookshanks
Hagrid|Fang

Which series features this town?
Stranger Things|Hawkins
Gilmore Girls|Stars Hollow
Dark|Winden
The Vampire Diaries|Mystic Falls

Which actor played this Batman villain?
Danny DeVito|The Penguin in Batman Returns
Jim Carrey|The Riddler in Batman Forever
Cillian Murphy|Scarecrow in Batman Begins
Aaron Eckhart|Harvey Dent in The Dark Knight

Which film features this robot?
Star Wars (1977)|C-3PO
Interstellar|TARS
Big Hero 6|Baymax
The Hitchhiker’s Guide to the Galaxy|Marvin

Which director made this Indian film?
Satyajit Ray|Pather Panchali
Mani Ratnam|Roja
Anurag Kashyap|Gangs of Wasseypur
Meghna Gulzar|Raazi

Which TV show is associated with this theme song?
Friends|I’ll Be There for You
The Big Bang Theory|The History of Everything
The Sopranos|Woke Up This Morning
House|Teardrop

Which filmmaker directed this thriller?
David Fincher|Gone Girl
Christopher Nolan|Memento
Martin Scorsese|Shutter Island
Denis Villeneuve|Prisoners

Which movie features this fictional sport or competition?
Harry Potter and the Philosopher’s Stone|Quidditch
Star Wars: The Phantom Menace|Podracing
Cars|The Piston Cup
The Hunger Games: Catching Fire|The Third Quarter Quell

Which actor played this character in the original Star Wars trilogy?
Mark Hamill|Luke Skywalker
Harrison Ford|Han Solo
Carrie Fisher|Leia Organa
Billy Dee Williams|Lando Calrissian

Which show follows this investigator?
Luther|John Luther
Broadchurch|Alec Hardy
Mare of Easttown|Mare Sheehan
Only Murders in the Building|Mabel Mora, an amateur sleuth

Which animated series features this character?
Death Note|Light Yagami
Attack on Titan|Mikasa Ackerman
One Piece|Roronoa Zoro
Fullmetal Alchemist: Brotherhood|Edward Elric

Which film features this ship or spacecraft?
Alien|Nostromo
Event Horizon|Lewis and Clark
Guardians of the Galaxy|Milano
2001: A Space Odyssey|Discovery One

Which composer wrote the score for this film?
John Williams|Raiders of the Lost Ark
Hans Zimmer|Inception
Howard Shore|The Lord of the Rings: The Return of the King
Michael Giacchino|Up

Which film is based on a novel by this author?
The Shining|Stephen King
Jurassic Park|Michael Crichton
Gone Girl|Gillian Flynn
The Martian|Andy Weir

Which actor played this character in an Indian streaming series?
Pankaj Tripathi|Madhav Mishra in Criminal Justice
Jaideep Ahlawat|Hathi Ram Chaudhary in Paatal Lok
Ali Fazal|Guddu Pandit in Mirzapur
Kay Kay Menon|Himmat Singh in Special Ops

Which country submitted this Oscar-winning international film?
South Korea|Parasite
Japan|Drive My Car
Denmark|Another Round
Iran|A Separation

Which movie features this famous fictional restaurant or café?
Casablanca|Rick’s Café Américain
Pulp Fiction|Jack Rabbit Slim’s
Ratatouille|Gusteau’s
The Emperor’s New Groove|Mudka’s Meat Hut

Which TV series features this fictional university or school?
Community|Greendale Community College
Wednesday|Nevermore Academy
Sex Education|Moordale Secondary School
Glee|William McKinley High School

Which character did this actor play in the Lord of the Rings trilogy?
Aragorn|Viggo Mortensen
Legolas|Orlando Bloom
Gimli|John Rhys-Davies
Boromir|Sean Bean

Which movie features this time-travel device?
Back to the Future|A modified DeLorean
Bill & Ted’s Excellent Adventure|A phone booth
Hot Tub Time Machine|A malfunctioning jacuzzi
Harry Potter and the Prisoner of Azkaban|A Time-Turner`.split("\n\n").flatMap(group => {
  const [stem, ...rows] = group.split("\n");
  const entries = rows.map(row => row.split("|") as [string, string]);
  const pool = entries.map(([answer]) => answer);
  return entries.map(([answer, clue]) => question(promptKey(clue + "|" + answer), `${stem}\n${clue}`, answer, pool));
});

export function nextTriviaQuestion(used: string[]) {
  const seen = new Set(used);
  const available = onDemand.filter(q => !seen.has(q.questionId));
  if (!available.length) return;
  const { questionId, prompt, choices, correct } = withChoices(available[randomInt(available.length)]!);
  return { questionId, prompt, choices, correct };
}
