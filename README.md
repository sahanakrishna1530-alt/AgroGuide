# 🌱 AgroGuide – From Seed to Sale

### Your Hard Work Deserves a Better Harvest.

AgroGuide is a smart, multilingual agricultural guidance platform designed to support small and marginal farmers in making informed farming decisions — from crop selection and sowing to cultivation, harvesting, and selling.

The platform combines rule-based crop suitability analysis, weather information, soil health interpretation, AI-powered farming assistance, and agricultural market intelligence in one accessible web application.

Our goal is to make practical agricultural information easier to understand and accessible to farmers, particularly in Karnataka and other parts of India.

---

## 🌾 Key Features

### 1. Smart Crop Recommendation
- Recommends suitable crops based on soil type, season, rainfall, and water availability.
- Uses a weighted, rule-based scoring algorithm.
- Evaluates crop suitability on a 100-point scale.
- Filters unsuitable crops before ranking recommendations.
- Displays the top three suitable crops with scores, explanations, and cultivation information.

### 2. Farmer Profile and Account Management
- Farmer registration and login.
- Account authentication using email or mobile number.
- Secure password hashing.
- Farmer profile management.
- Persistent account storage using SQLite.

### 3. Soil Health Interpreter
- Helps interpret Soil Health Card information.
- Evaluates soil pH and available nutrient levels.
- Provides soil condition classifications.
- Assesses compatibility between soil conditions and crops.
- Provides guidance without inventing fertilizer application doses.

### 4. Location and Weather Intelligence
- Location detection using GPS.
- Location search and reverse geocoding.
- Weather information and seven-day forecasts.
- Weather-aware farming and sowing guidance.
- Weather information through the Open-Meteo API.

### 5. Crop Growth Calendar
- Tracks crop growth stages using the sowing date.
- Displays stage-wise cultivation information.
- Helps farmers understand important crop development phases.
- Provides irrigation guidance based on weather conditions.

### 6. AI Farmer Assistant
- AI-powered agricultural question-answering assistant.
- Integrated with Google's Gemini API.
- Helps answer farming-related questions.
- Supports English, Kannada, and Hindi interactions.
- Includes an offline agricultural knowledge fallback.
- Provides practical guidance related to crops, weather, sowing, and farming.

### 7. Mandi and Market Intelligence
- Retrieves agricultural market prices through the Agmarknet dataset available via data.gov.in.
- Supports district-specific market filtering.
- Includes optional CEDA Ashoka market data integration.
- Supports multiple API-key fallback configurations.
- Displays market price information with reporting dates and source status.
- Supports cached and reference data when live sources are unavailable.

### 8. Harvest and Selling Advisor
- Estimates expected harvest windows using crop duration and sowing dates.
- Provides harvest-readiness guidance.
- Supports nearby APMC market comparisons.
- Includes MSP comparison where applicable.
- Provides a net sale proceeds calculator.
- Includes government agricultural scheme filtering.

### 9. Multilingual and Voice Support
- English
- Kannada (ಕನ್ನಡ)
- Hindi (हिन्दी)

Additional accessibility features:
- Language preference persistence.
- Voice-based farmer assistance.
- Text-to-speech support.
- Voice navigation for supported farming queries.

### 10. Offline Support
- Service worker-based caching.
- Offline access to supported application resources.
- Locally saved farmer preferences and farm information.
- Cached information and built-in agricultural knowledge for supported offline features.

---

## 🧠 Crop Recommendation Algorithm

AgroGuide uses a **rule-based weighted scoring algorithm**, not a machine-learning model trained on a dataset.

Each crop is evaluated against the farmer's agricultural conditions.

| Suitability Factor | Weight |
|---|---:|
| Soil compatibility | 30 |
| Seasonal compatibility | 30 |
| Rainfall suitability | 25 |
| Water availability | 15 |
| **Total** | **100** |

The system calculates a suitability score for each crop.

Crops are evaluated, unsuitable options are filtered, and the remaining crops are ranked to identify the most suitable recommendations.

Market information is treated separately from crop suitability so that a high market price does not automatically make an unsuitable crop a recommendation.

---

## 🛠️ Technology Stack

| Technology | Purpose |
|---|---|
| HTML5 | Website structure |
| CSS3 | Styling and responsive interface |
| JavaScript (ES Modules) | Frontend functionality and application logic |
| Node.js | Backend runtime |
| Express.js | Backend server and API routes |
| SQLite | Farmer account and application data storage |
| Gemini API | AI-powered farmer assistance |
| Open-Meteo API | Weather forecasts and geocoding |
| Nominatim | Reverse geocoding |
| data.gov.in / Agmarknet | Agricultural market price data |
| CEDA Ashoka API | Optional agricultural market data integration |
| Chart.js | Data visualization |
| Web Speech APIs | Voice input and speech functionality |
| Service Workers | Offline support |
| Git and GitHub | Version control and source code management |
| Render | Backend and web application deployment |

---

## 🏗️ Project Architecture

AgroGuide follows a frontend-backend architecture.

```text
                 FARMER
                    |
                    v
          FRONTEND (HTML/CSS/JS)
                    |
                    v
             EXPRESS SERVER
                    |
       +------------+------------+
       |            |            |
       v            v            v
   SQLite DB    Gemini API    External APIs
       |            |            |
       |            |       +----+------+
       |            |       |           |
       |            |    Weather     Mandi Data
       |            |    Open-Meteo  data.gov.in
       |            |                CEDA (optional)
       |            |
       +------------+------------+
                    |
                    v
             FARMER GUIDANCE
```

---

## 📁 Project Structure

```text
AgroGuide/
│
├── index.html
├── style.css
├── script.js
├── translations.js
├── server.js
├── db.js
├── knowledge_base.js
│
├── market_intel.js
├── soil_interpreter.js
├── cultivation_advisor.js
├── harvest_market_advisor.js
├── voice_assistant.js
│
├── data/
│   ├── crops.json
│   ├── farming_knowledge.json
│   ├── calendar.json
│   └── irrigation.json
│
├── tests/
│   └── server and module tests
│
├── docs/
│   └── project documentation
│
├── sw.js
├── package.json
├── package-lock.json
└── README.md
```

### Important File Descriptions

| File | Responsibility |
|---|---|
| `index.html` | Main application interface |
| `style.css` | Styling and responsive design |
| `script.js` | Main frontend logic and feature integration |
| `translations.js` | English, Kannada, and Hindi translations |
| `server.js` | Express backend, API endpoints, authentication integration, and external API communication |
| `db.js` | SQLite database, farmer accounts, and authentication-related database operations |
| `knowledge_base.js` | Offline farming knowledge retrieval |
| `market_intel.js` | Crop ranking, market analysis, risk calculations, and profit estimates |
| `soil_interpreter.js` | Soil health interpretation and crop-soil compatibility |
| `cultivation_advisor.js` | Crop growth calendar, irrigation, and cultivation guidance |
| `harvest_market_advisor.js` | Harvest readiness, market comparisons, and scheme filtering |
| `voice_assistant.js` | Multilingual voice intent matching and farming assistance |
| `sw.js` | Service worker and offline resource caching |
| `data/` | Agricultural reference datasets in JSON format |
| `tests/` | Automated application and backend tests |
| `package.json` | Project metadata, dependencies, and development scripts |

---

## ⚙️ Installation and Local Setup

### Prerequisites

- Node.js 22.13.0 or later.
- npm.
- Visual Studio Code (recommended).
- A modern web browser.

### Step 1: Clone the Repository

```bash
git clone https://github.com/sahanakrishna1530-alt/AgroGuide.git
```

### Step 2: Navigate to the Project

```bash
cd AgroGuide
```

### Step 3: Install Dependencies

```bash
npm install
```

### Step 4: Configure Environment Variables

Create a `.env` file in the project root.

Configure the required credentials according to the services you want to enable.

```env
PORT=3000

GEMINI_API_KEY=your_gemini_api_key

ADMIN_PASSCODE=your_admin_passcode

SESSION_SECRET=your_long_random_secret

DATA_GOV_API_KEY=your_data_gov_api_key

DATA_GOV_API_KEY_2=your_backup_api_key
DATA_GOV_API_KEY_3=your_backup_api_key
DATA_GOV_API_KEY_4=your_backup_api_key

CEDA_API_KEY=your_ceda_api_key

AGROGUIDE_DATA_DIR=./data
```

**Security:** Never commit `.env` files, API keys, passwords, or session secrets to GitHub.

Some integrations are optional. Refer to the backend configuration for supported environment variables.

### Step 5: Start the Application

```bash
npm start
```

Alternatively:

```bash
npm run dev
```

Open your browser and visit:

```text
http://localhost:3000
```

---

## 🧪 Testing

AgroGuide includes automated tests using Node.js's built-in test runner.

Run:

```bash
npm test
```

Check JavaScript syntax:

```bash
npm run lint
```

Build validation:

```bash
npm run build
```

---

## 🚀 Deployment

AgroGuide is deployed using Render.

The application uses a Node.js backend, and the Express server serves the application and handles backend API operations.

For production deployment:

1. Connect the GitHub repository to Render.
2. Configure the Node.js environment.
3. Set the required environment variables in Render.
4. Use `npm install` for dependency installation.
5. Use `npm start` as the start command.
6. Configure persistent storage for SQLite and other runtime data.

**Important:** Render's temporary filesystem is not suitable for permanent farmer account storage. Configure a persistent disk and set `AGROGUIDE_DATA_DIR` or `DB_PATH` to a location on that disk to preserve data across deployments and restarts.

API credentials must be configured as environment variables and must never be exposed in frontend JavaScript.

---

## 🔐 Security and Data Handling

- Passwords are hashed using Node.js cryptographic functions.
- Authentication uses server-side session handling.
- API credentials are configured through environment variables.
- Farmer account data is stored in SQLite.
- Persistent storage is required for account data to survive deployments on ephemeral hosting.
- External API failures are handled through supported fallback mechanisms.

---

## ⚠️ Limitations

- Crop recommendations are based on predefined agricultural rules and reference data, not a trained machine-learning model.
- Crop suitability scores are guidance estimates and do not guarantee agricultural success.
- Weather accuracy depends on the external weather provider and location information.
- Live mandi data depends on external API availability, permissions, and reporting updates.
- Cached and reference market prices must not be interpreted as guaranteed current prices.
- AI-generated farming guidance may require verification from agricultural experts.
- Actual cultivation decisions should consider local conditions and advice from KVK or the relevant agriculture department.

---

## 🔮 Future Enhancements

- Integration of verified regional agricultural datasets.
- More crop varieties and district-level farming recommendations.
- Improved AI-based agricultural advisory capabilities.
- Additional Indian regional languages.
- More detailed farm analytics and yield tracking.
- Expanded government scheme information.
- Improved offline-first functionality.

---

## 👩‍💻 Project Information

**Project Name:** AgroGuide – From Seed to Sale

**Tagline:** Your Hard Work Deserves a Better Harvest.

**Developed at:** Cambridge Institute of Technology, KR Puram, Bengaluru.

**Project Domain:** Agriculture Technology / Smart Farming / Web Development.

**GitHub Repository:**
https://github.com/sahanakrishna1530-alt/AgroGuide

---

## 🙏 Acknowledgements

We acknowledge the services and technologies that support this project:

- Google Gemini
- Open-Meteo
- data.gov.in / Agmarknet
- CEDA Ashoka
- OpenStreetMap / Nominatim
- Node.js and Express.js
- Chart.js

---

**AgroGuide – Empowering farmers with accessible information, practical guidance, and smarter agricultural decisions. 🌱**

*Built with technology, dedication, and a vision for better farming.*
