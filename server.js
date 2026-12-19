const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const ExcelJS = require("exceljs");
const mongoose = require("mongoose");
const cors = require("cors");
const multer = require("multer");
const csv = require("csv-parser");
const fs = require("fs");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const helmet = require("helmet");
const axios = require("axios");
require("dotenv").config();
const rateLimit = require("express-rate-limit");
const compression = require("compression");
const app = express();



/* =========================================
   SOCKET.IO SERVER
========================================= */

const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: [
      "https://calling-crmfrontend.vercel.app",
      "https://calling-crmfrontend-95in.vercel.app",
      "https://calling-crmfrontend-kv6d.vercel.app",
      "https://crm-frontend-4191q4glk-punam-kasabes-projects.vercel.app",
      "http://localhost:3000"
    ],

    methods: [
      "GET",
      "POST",
      "PUT",
      "DELETE"
    ],

    credentials: true
  }
});

app.set("trust proxy", 1);

app.use(helmet());

app.use(compression());


/* =========================================
   SOCKET.IO CONNECTION
========================================= */
io.on("connection", (socket) => {

  console.log("Socket connected:", socket.id);

  socket.on("register-executive", (email) => {

    if (!email) return;

    const executiveEmail =
      email.toLowerCase().trim();

    socket.join(
      `executive_${executiveEmail}`
    );

    console.log(
      "Executive joined room:",
      executiveEmail
    );

  });

  socket.on("disconnect", () => {

    console.log(
      "Socket disconnected:",
      socket.id
    );

  });

});


/* =========================================
   CORS
========================================= */

const allowedOrigins = [
  "https://calling-crmfrontend.vercel.app",
  "https://calling-crmfrontend-95in.vercel.app",
  "https://calling-crmfrontend-kv6d.vercel.app",
  "https://crm-frontend-4191q4glk-punam-kasabes-projects.vercel.app",
  "http://localhost:3000",

  // AFFORDABLE LIFE WEBSITE
  "https://affordablelife.in",
  "https://www.affordablelife.in"
];

app.use(
  cors({
    origin: function (origin, callback) {

      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        console.log("Blocked Origin:", origin);
        callback(new Error("CORS blocked ❌"));
      }

    },

    methods: [
      "GET",
      "POST",
      "PUT",
      "DELETE",
      "OPTIONS"
    ],

    allowedHeaders: [
      "Content-Type",
      "Authorization"
    ],

    credentials: true
  })
);

app.use(express.json());




const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: "Too many login attempts ❌"
});

/* =========================================
   MONGODB
========================================= */
mongoose.set("strictQuery", false);

if (!process.env.MONGO_URI) {
  throw new Error("MONGO_URI missing ❌");
}

if (!process.env.JWT_SECRET) {
  throw new Error("JWT_SECRET missing ❌");
}

mongoose.connect(process.env.MONGO_URI)

  .then(() => {
    console.log("MongoDB Connected ✅");
  })

  .catch((err) => {
    console.log("DB Error ❌", err);
  });



/* =========================================
   PHONE NORMALIZER
========================================= */

 const normalizePhone = (phone) => {

  if (!phone) return "";

  // REMOVE EVERYTHING EXCEPT DIGITS
  let cleaned = String(phone)
    .replace(/\D/g, "");

  // REMOVE INDIA CODE
  if (cleaned.startsWith("91") && cleaned.length > 10) {
    cleaned = cleaned.slice(-10);
  }


  // REMOVE 0091
  if (cleaned.startsWith("0091") && cleaned.length > 10) {
    cleaned = cleaned.slice(-10);
  }

  // KEEP LAST 10 DIGITS
  if (cleaned.length > 10) {
    cleaned = cleaned.slice(-10);
  }

  return cleaned;
};


/* =========================================
   USER SCHEMA
========================================= */

const userSchema = new mongoose.Schema({

  name: String,

  email: {
    type: String,
    lowercase: true,
    trim: true,
    unique: true
  },

  phone: {
    type: String,
    trim: true
  },

  birth_date: Date,   // 👈 NEW FIELD

  password: {
    type: String,
    select: false
  },

  role: String,

  passwordChangedAt: {
  type: Date
},

  can_import: Boolean,

  can_export: Boolean,

  can_delete_lead: Boolean,

  can_access_project: Boolean,

  status: {
    type: String,
    default: "active"
  }

}, {
  timestamps: true
});


/* =========================================
   LEAD SCHEMA
========================================= */

const leadSchema = new mongoose.Schema({

  name: String,
  phone: {
  type: String,
  trim: true,
  unique: true,
  index: true
},

  email: {
    type: String,
    lowercase: true,
    trim: true
  },
  source: String,

  project: String,
  status: {
  type: String,
  trim: true,
  default: "New",
  enum: [
    "New",
    "Fresh",
    "Ringing",
    "Connected",
    "Interested",
    "Very Interested",
    "Old Booking From Old Data",
    "Not Interested",
    "Call Cut",
    "Busy",
    "Call Back",
    "Switched Off",
    "Switch Off",
    "Number Not Reachable",
    "Invalid Number",
    "Wrong Number",
    "Duplicate Lead",
    "Follow Up",
    "Followup",
    "Follow Up Done",
    "Meeting Scheduled",
    "Site Visit Planned",
    "Site Visit Done",
     "Office Visit",
    "Negotiation",
    "Payment Pending",
    "Booked",
    "Other Property Booked",
    "Token Received",
    "Cancelled",
    "Future Prospect",
    "No Response",
    "Decision Pending",
    "Site Visit Pending",
    "Direct Site Visit",
    "Office visit",
    "Out of Service"
  ]
},

  description: {
    type: String,
    default: ""
  },
 
  subSource: {
    type: String,
    default: ""
  },

  closingExecutive: {
    type: String,
    default: ""
  },

  remark: {
    type: String,
    default: ""
  },

  executive_remark: {
  type: String,
  default: ""
},

attending_remark: {
  type: String,
  default: ""
},


  // =========================================
  // EXECUTIVE REMARK HISTORY
  // OLD REMARK FIELD WILL REMAIN UNCHANGED
  // =========================================

  executive_remark_history: [
    {
      executive_name: {
        type: String,
        default: ""
      },

      executive_email: {
        type: String,
        lowercase: true,
        trim: true,
        default: ""
      },

      remark: {
        type: String,
        default: ""
      },

      remark_date: {
        type: Date,
        default: Date.now
      }
    }
  ],

  
  followup_date: {
    type: Date,
    default: null
  },

  attended_by: [
  {
    type: String
  }
],

  visitDate: {
  type: Date,
  default: null
  },
  

  assignedTo: {
  type: String,
  default: "",
  trim: true
  },

  assigned_to: {
    type: String,
    lowercase: true,
    trim: true
  },

  assigned_to_email: {
  type: String,
  lowercase: true,
  trim: true,
  default: ""
},

// =========================================
// MULTIPLE EXECUTIVE VISIBILITY
// SITE VISIT + ATTENDING + CLOSING
// =========================================

visible_to: {
  type: [String],
  default: []
},

assignedDate: {
  type: Date,
  default: null
},

  executive_email: {
  type: String,
  lowercase: true,
  trim: true
},

  assigned_manager: {
    type: String,
    lowercase: true,
    trim: true,
    default: ""
  },



  visit_created: {
    type: Boolean,
    default: false
  },

  visit_status: {
    type: String,
    default: "",
    enum: [
      "",
     "IN_OFFICE",
    "VISIT_PENDING",
    "VISIT_DONE",
    "FOLLOWUP",
    "DECISION_PENDING",
    "NEGOTIATION",
    "BOOKED",
    "TOKEN_RECEIVED",
    "LOAN_PROCESS",
    "REGISTRATION_PENDING",
    "REGISTERED",
    "NOT_BOOKED",
    "CANCELLED"
    ]
  },

  created_by: {
    type: String,
    default: ""
  },

  created_date: {
  type: Date,
  default: Date.now
  },

 // =============================
// META LEAD ADS FIELDS
// =============================
meta_lead_id: {
  type: String,
  index: true,
  sparse: true
},

meta_page_id: {
  type: String,
  default: ""
},

meta_form_id: {
  type: String,
  default: ""
},

// ==========================================
// META AD / CAMPAIGN DETAILS
// ==========================================

ad_id: {
  type: String,
  default: ""
},

ad_name: {
  type: String,
  default: ""
},
adset_id: {
  type: String,
  default: ""
},

adset_name: {
  type: String,
  default: ""
},

meta_campaign_id: {
  type: String,
  default: ""
},

meta_campaign_name: {
  type: String,
  default: ""
},

meta_campaign_lookup_status: {
  type: String,
  default: ""
},

meta_ad_id: {
  type: String,
  default: ""
},

meta_created_time: {
  type: Date,
  default: null
},

meta_field_data: {
  type: mongoose.Schema.Types.Mixed,
  default: {}
},


  next_call_date: {
    type: Date,
    default: null
  },
  
  upload_batch: {
    type: Number,
    default: 0
  },

  totalBookings: {
  type: Number,
  default: 0
  },
last_activity_by: {
  type: String,
  default: ""
},

last_activity_date: {
  type: Date,
  default: null
},
  followups: [
    {
      note: String,

      status: String,

      next_call_date: Date,

      created_at: {
        type: Date,
        default: Date.now
      }
    }
  ]

}, {
  timestamps: true
});

leadSchema.index({ assigned_to: 1 });
leadSchema.index({ assigned_manager: 1 });
leadSchema.index({ status: 1 });
leadSchema.index({ next_call_date: 1 });
leadSchema.index({ createdAt: -1 });


/* =========================================
   LEAD ACTIVITY HISTORY SCHEMA
========================================= */

const leadActivitySchema = new mongoose.Schema({

  leadId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Lead",
    required: true,
    index: true
  },

  activityType: {
    type: String,
    required: true
  },

  title: {
    type: String,
    default: ""
  },

  description: {
    type: String,
    default: ""
  },

  oldValue: {
    type: mongoose.Schema.Types.Mixed,
    default: null
  },

  newValue: {
    type: mongoose.Schema.Types.Mixed,
    default: null
  },

  remark: {
    type: String,
    default: ""
  },

  performedBy: {
    type: String,
    default: ""
  },

  performedByName: {
    type: String,
    default: ""
  },

  extraData: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  }

}, {
  timestamps: true
});

leadActivitySchema.index({ leadId: 1, createdAt: -1 });

const LeadActivity =
  mongoose.models.LeadActivity ||
  mongoose.model("LeadActivity", leadActivitySchema);

/* =========================================
   MY LEADS PERFORMANCE INDEXES
========================================= */

leadSchema.index({
  executive_email: 1,
  createdAt: -1
});

leadSchema.index({
  assigned_to_email: 1,
  createdAt: -1
});

leadSchema.index({
  closingExecutive: 1,
  createdAt: -1
});

/* =========================================
   VISIT SCHEMA
========================================= */

const visitSchema = new mongoose.Schema(

  {

    /* =========================================
       LINK TO ORIGINAL LEAD
    ========================================= */

    leadId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Lead",
      default: null
    },


    /* =========================================
       CLIENT DETAILS
    ========================================= */

    clientName: {
      type: String,
      default: ""
    },

    mobile: {
      type: String,
      default: "",
      index: true
    },

    project: {
      type: String,
      default: ""
    },


    /* =========================================
       RECEPTION / ATTENDING
    ========================================= */

    attendedManager: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },

    receptionUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },


    /* =========================================
       VISIT STATUS
    ========================================= */

    visitStatus: {
      type: String,

      enum: [
        "IN_OFFICE",
        "VISIT_PENDING",
        "VISIT_DONE",
        "FOLLOWUP",
        "DECISION_PENDING",
        "NEGOTIATION",
        "BOOKED",
        "TOKEN_RECEIVED",
        "LOAN_PROCESS",
        "REGISTRATION_PENDING",
        "REGISTERED",
        "NOT_BOOKED",
        "CANCELLED"
      ],

      default: "IN_OFFICE"
    },


    /* =========================================
       BOOKING STATUS
    ========================================= */

    bookingStatus: {
      type: String,

      enum: [
        "PENDING",
        "DECISION_PENDING",
        "NEGOTIATION",
        "BOOKED",
        "TOKEN_RECEIVED",
        "LOAN_PROCESS",
        "REGISTRATION_PENDING",
        "REGISTERED",
        "NOT_BOOKED",
        "CANCELLED"
      ],

      default: "PENDING"
    },


    /* =========================================
       MANAGER
    ========================================= */

    assigned_manager: {
      type: String,
      default: ""
    },


    /* =========================================
       CALLING HISTORY
    ========================================= */

    calling_by: [
      {
        type: String
      }
    ],


    /* =========================================
       ATTENDED BY
    ========================================= */

    attended_by: [
      {
        type: String
      }
    ],

    /* =========================================
   SITE VISIT BY
========================================= */

site_visit_by: [
  {
    type: String
  }
],

/* =========================================
   CLOSING BY
========================================= */

closing_by: [
  {
    type: String
  }
],

    /* =========================================
       OTHER DETAILS
    ========================================= */

    remark: {
      type: String,
      default: ""
    },

    department: {
      type: String,
      default: ""
    },

    source: {
      type: String,
      default: ""
    },

    assigned_to: {
      type: String,
      default: ""
    },


    /* =========================================
       CURRENT VISIT STATUS
    ========================================= */

   status: {
   type: [String],
  default: ["New"]
},

    /* =========================================
       CLIENT TYPE
       Old = Already exists in Lead collection
       New = Walk-in / no existing lead
    ========================================= */

    clientType: {
      type: String,

      enum: [
        "New",
        "Old",
          "Other"
      ],

      default: "New"
    },


    /* =========================================
       VISIT DATE
    ========================================= */

    visitDate: {
      type: Date,
      default: Date.now
    }

  },

  {
    timestamps: true
  }

);


/* =========================================
   INDEXES
========================================= */

visitSchema.index({
  mobile: 1
});

visitSchema.index({
  leadId: 1
});

visitSchema.index({
  visitDate: -1
});

visitSchema.index({
  visitStatus: 1
});

visitSchema.index({
  bookingStatus: 1
});


/* =========================================
   FOLLOWUP SCHEMA
========================================= */

const followupSchema = new mongoose.Schema({

  leadId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Lead"
  },

  clientName: String,
  phone: String,
  project: String,
  executive: String,

  note: {
    type: String,
    default: ""
  },

  followup_date: Date,

  status: {
    type: String,
    default: "Followup"
  }

}, {
  timestamps: true
});

const callLogSchema = new mongoose.Schema(
{
  leadId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Lead"
  },

  executive: String,

  phone: String,

  status: {
    type: String,
    default: "Connected"
  },

  duration: {
    type: Number,
    default: 0
  },

  startedAt: Date,

  endedAt: Date
},
{
  timestamps: true
}
);

app.get("/api/reception-dashboard", async (req, res) => {

  try {

    const today = new Date();

    today.setHours(0, 0, 0, 0);

    const tomorrow = new Date(today);

    tomorrow.setDate(tomorrow.getDate() + 1);

    // Total Visits
    const totalVisits = await Visit.countDocuments();

    // Today's Visit Count
    const todayVisits = await Visit.countDocuments({

      createdAt: {
        $gte: today,
        $lt: tomorrow
      }

    });

    // Assigned Managers
    const assignedManagers = await User.countDocuments({

      role: "manager"

    });

    // ✅ Today's Visit List
    const todayVisitList = await Visit.find({

      createdAt: {
        $gte: today,
        $lt: tomorrow
      }

    })

    .sort({ createdAt: -1 })

   .select(
  "clientName mobile project assigned_manager visitDate visitStatus createdAt"
);

    res.json({

      totalVisits,
      todayVisits,
      assignedManagers,
      todayVisitList

    });

  }

  catch (err) {

    console.log(err);

    res.status(500).json({

      message: "Server Error"

    });

  }

});
/* =========================================
   PROJECT SCHEMA
========================================= */

const projectSchema = new mongoose.Schema({

  name: String,

  city: String,

  address: String,

  projectId: {
    type: String,
    unique: true
  },

  description: String,

  active: {
    type: Boolean,
    default: true
  }

}, {
  timestamps: true
});

/* =========================================
   MODELS
========================================= */

const User = mongoose.model(
  "User",
  userSchema
);

const Lead = mongoose.model(
  "Lead",
  leadSchema
);

/* =========================================
   COLLECT CHAT ROUND ROBIN COUNTER
========================================= */

const collectChatCounterSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      default: "collectchat_assignment"
    },

    value: {
      type: Number,
      default: 0
    }
  },
  {
    timestamps: true
  }
);

const CollectChatCounter =
  mongoose.models.CollectChatCounter ||
  mongoose.model(
    "CollectChatCounter",
    collectChatCounterSchema
  );
  
// ==========================================
// META LEAD ROUND-ROBIN COUNTER
// ==========================================

const MetaAssignmentCounterSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      unique: true,
      default: "meta_lead_assignment"
    },

    value: {
      type: Number,
      default: 0
    }
  },
  {
    timestamps: true
  }
);

const MetaAssignmentCounter =
  mongoose.models.MetaAssignmentCounter ||
  mongoose.model(
    "MetaAssignmentCounter",
    MetaAssignmentCounterSchema
  );

  // ==========================================
// META LEAD EXECUTIVES
// ==========================================

const META_EXECUTIVES = [
  {
    name: "Jyoti",
    email: "jyoti@zaminwale.com"
  },
  {
    name: "Vrushali",
    email: "vrushali@zaminwale.com"
  },
  {
    name: "Rakhi",
    email: "rakhi@zaminwale.com"
  },
  {
    name: "Shaila",
    email: "shaila@zaminwale.com"
  },
 
  {
    name: "Manisha",
    email: "manisha@zaminwale.com"
  }
];
       
// ==========================================
// META FIELD DATA PARSER
// ==========================================

function getMetaField(fieldData, possibleNames = []) {
  if (!Array.isArray(fieldData)) {
    return "";
  }

  const wantedNames = possibleNames.map((name) =>
    String(name)
      .toLowerCase()
      .trim()
      .replace(/\s+/g, "_")
  );

  const field = fieldData.find((item) => {
    const fieldName = String(item?.name || "")
      .toLowerCase()
      .trim()
      .replace(/\s+/g, "_");

    return wantedNames.includes(fieldName);
  });

  if (!field) {
    return "";
  }

  if (Array.isArray(field.values)) {
    return String(field.values[0] || "").trim();
  }

  return String(field.values || "").trim();
}

const Visit = mongoose.model(
  "Visit",
  visitSchema
);

const Project = mongoose.model(
  "Project",
  projectSchema
);

const Followup = mongoose.model(
  "Followup",
  followupSchema
);

const CallLog = mongoose.model(
  "CallLog",
  callLogSchema
);

/* =========================================
   AUTO ASSIGN LEAD TO EXECUTIVE
   ROUND ROBIN
========================================= */

async function autoAssignLead() {

  try {

    /* =====================================
       GET ACTIVE EXECUTIVES
    ===================================== */

    const executives = await User.find({

      role: {
        $regex: /^executive$/i
      },

      status: {
        $ne: "inactive"
      },

      email: {
        $exists: true,
        $nin: ["", null]
      }

    })
    .sort({
      _id: 1
    });


    /* =====================================
       NO EXECUTIVE FOUND
    ===================================== */

    if (!executives.length) {

      console.log(
        "No active executive found for auto assignment"
      );

      return {

        assigned_to: "",

        assigned_to_email: ""

      };

    }

    /* =====================================
       FIND LAST AUTO ASSIGNED LEAD
    ===================================== */

    const lastLead =
      await Lead.findOne({

        assigned_to: {
          $exists: true,

          $nin: [
            "",
            null,
            "null",
            "undefined"
          ]
        }

      })
      .sort({

        assignedDate: -1,

        createdAt: -1

      });


    /* =====================================
       DEFAULT EXECUTIVE
    ===================================== */

    let index = 0;


    /* =====================================
       FIND NEXT EXECUTIVE
    ===================================== */

    if (lastLead) {

      const lastIndex =
        executives.findIndex(

          (user) =>

            user.email
              ?.toLowerCase()
              .trim() ===

            lastLead.assigned_to
              ?.toLowerCase()
              .trim()

        );


      if (lastIndex >= 0) {

        index =
          (lastIndex + 1) %
          executives.length;

      }

    }


    /* =====================================
       SELECT EXECUTIVE
    ===================================== */

    const executive =
      executives[index];


    const email =
      executive.email
        ?.toLowerCase()
        .trim();


    console.log(
      "AUTO ASSIGNED TO:",
      email
    );


    return {

      assigned_to: email,

      assigned_to_email: email

    };

  }

  catch (err) {

    console.log(
      "AUTO ASSIGN ERROR:",
      err
    );

    return {

      assigned_to: "",

      assigned_to_email: ""

    };

  }

}



/* =========================================
   BOOKING SCHEMA
========================================= */

const bookingSchema = new mongoose.Schema({

  leadId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Lead"
  },

  clientName: String,

  phone: String,

  project: String,

  unitNo: String,

  bookingAmount: Number,

  executive: String,

  attendingOfficer: String,

  bookingDate: {
    type: Date,
    default: Date.now
  }

},{
  timestamps:true
});

const Booking =
mongoose.model(
"Booking",
bookingSchema
);


/* =========================================
   DAILY REPORT SCHEMA
========================================= */

const dailyReportSchema = new mongoose.Schema({

  executive_email: {
    type: String,
    lowercase: true,
    trim: true
  },

  executive_name: String,

  reportDate: {
    type: Date,
    default: Date.now
  },

  totalCalls: {
    type: Number,
    default: 0
  },

  connectedCalls: {
    type: Number,
    default: 0
  },

  interested: {
    type: Number,
    default: 0
  },

  followups: {
    type: Number,
    default: 0
  },

  siteVisits: {
    type: Number,
    default: 0
  },

  bookings: {
    type: Number,
    default: 0
  },

  pendingWork: {
    type: String,
    default: ""
  },

  tomorrowPlan: {
    type: String,
    default: ""
  },

  summary: {
    type: String,
    default: ""
  }

}, {
  timestamps: true
});

const DailyReport = mongoose.model(
  "DailyReport",
  dailyReportSchema
);
/* =========================================
   TOTAL BOOKINGS
========================================= */

app.get("/api/bookings-count", async (req, res) => {

  try {

    const totalBookings =
      await Booking.countDocuments();

    res.json({
      total: totalBookings
    });

  }

  catch (err) {

    console.log(err);

    res.status(500).json({
      message: "Failed"
    });

  }

});

/* =========================================
   FILE UPLOAD
========================================= */

const upload = multer({

  dest: "uploads/",

  fileFilter: (req, file, cb) => {

    if (
      file.mimetype === "text/csv" ||
      file.originalname.endsWith(".csv")
    ) {
      cb(null, true);
    } else {
      cb(new Error("Only CSV files allowed ❌"));
    }

  }

});

/* =========================================
   COLLECT.CHAT WEBHOOK
   AUTO ROUND-ROBIN ASSIGNMENT
========================================= */

app.post("/api/collectchat-webhook", async (req, res) => {

  try {

    console.log("=========================================");
    console.log("COLLECT.CHAT WEBHOOK RECEIVED");
    console.log("COLLECTCHAT DATA =", req.body);
    console.log("=========================================");


    /* =====================================
       GET DATA
    ===================================== */

    const name =
      String(
        req.body.name ||
        req.body.client_name ||
        ""
      ).trim();


    const phone =
      normalizePhone(
        req.body.phone ||
        req.body.mobile ||
        ""
      );


    const location =
      String(
        req.body.location ||
        ""
      ).trim();


    console.log("NAME =", name);
    console.log("PHONE =", phone);
    console.log("LOCATION =", location);


    /* =====================================
       PHONE VALIDATION
    ===================================== */

    if (!phone) {

      console.log(
        "❌ COLLECTCHAT PHONE MISSING"
      );

      return res.status(400).json({

        success: false,

        message:
          "Phone missing"

      });

    }


    /* =====================================
       DUPLICATE CHECK
    ===================================== */

    const existingLead =
      await Lead.findOne({
        phone: phone
      });


    if (existingLead) {

      console.log(
        "⚠️ DUPLICATE COLLECTCHAT LEAD:",
        existingLead._id
      );

      return res.status(200).json({

        success: true,

        duplicate: true,

        message:
          "Lead already exists",

        leadId:
          existingLead._id,

        assigned_to:
          existingLead.assigned_to_email ||
          existingLead.assigned_to ||
          ""

      });

    }


    /* =====================================
       EXECUTIVE LIST
    ===================================== */

    const executives = [

      {
        name: "Jyoti",
        email: "jyoti@zaminwale.com"
      },

      {
        name: "Vrushali",
        email: "vrushali@zaminwale.com"
      },

      {
        name: "Shaila",
        email: "shaila@zaminwale.com"
      },

      {
        name: "Rakhi",
        email: "rakhi@zaminwale.com"
      },

    

    ];


    /* =====================================
       VALIDATE EXECUTIVE LIST
    ===================================== */

    if (
      !executives.length
    ) {

      console.error(
        "❌ NO EXECUTIVES CONFIGURED"
      );

      return res.status(500).json({

        success: false,

        message:
          "No executives configured"

      });

    }


    /* =====================================
       ATOMIC MONGODB COUNTER

       Counter MongoDB मध्ये कायम save राहील.

       PropertiesService वापरायचा नाही.
    ===================================== */

    const counter =
      await CollectChatCounter.findOneAndUpdate(

        {
          _id:
            "collectchat_assignment"
        },

        {
          $inc: {
            value: 1
          }
        },

        {
          new: true,

          upsert: true,

          setDefaultsOnInsert: true
        }

      );


    /* =====================================
       ROUND ROBIN INDEX
    ===================================== */

    const currentIndex =
      (
        Number(counter.value) - 1
      ) %
      executives.length;


    /* =====================================
       ASSIGNED EXECUTIVE
    ===================================== */

    const assignedExecutive =
      executives[currentIndex];


    console.log(
      "========================================="
    );

    console.log(
      "CHATBOT COUNTER =",
      counter.value
    );

    console.log(
      "ROUND ROBIN INDEX =",
      currentIndex
    );

    console.log(
      "ASSIGNED EXECUTIVE =",
      assignedExecutive.name
    );

    console.log(
      "ASSIGNED EMAIL =",
      assignedExecutive.email
    );

    console.log(
      "========================================="
    );


    /* =====================================
       CREATE LEAD
    ===================================== */

    const lead =
      await Lead.create({

        name:
          name,

        phone:
          phone,

        email:
          req.body.email ||
          "",

        project:
          location,
        source:
        "Chatbot",

       subSource:
       "Chatbot",

        status:
          "New",


        /* ===============================
           AUTO ASSIGNMENT
        =============================== */

        assigned_to:
          assignedExecutive.email,

        assigned_to_email:
          assignedExecutive.email,

        assignedDate:
          new Date(),


        /* ===============================
           OTHER FIELDS
        =============================== */

        created_by:
          "Chatbot",

        created_date:
          new Date()

      });


    /* =====================================
       REALTIME NOTIFICATION
    ===================================== */

    try {

      io.to(
        `executive_${assignedExecutive.email}`
      ).emit(

        "new-lead",

        {

          leadId:
            lead._id,

          name:
            lead.name,

          phone:
            lead.phone,

          project:
            lead.project,

          source:
            "Chatbot",

          assigned_to:
            assignedExecutive.email,

          assigned_to_name:
            assignedExecutive.name

        }

      );


      console.log(
        "🔔 SOCKET NOTIFICATION SENT TO:",
        assignedExecutive.email
      );

    }

    catch (socketError) {

      /*
       Socket notification fail झाली
       तरी lead creation successful राहील.
      */

      console.error(
        "⚠️ SOCKET NOTIFICATION ERROR:",
        socketError.message
      );

    }


    /* =====================================
       SUCCESS LOG
    ===================================== */

    console.log(
      "========================================="
    );

    console.log(
      "✅ COLLECTCHAT LEAD CREATED"
    );

    console.log(
      "LEAD ID =",
      lead._id
    );

    console.log(
      "NAME =",
      lead.name
    );

    console.log(
      "PHONE =",
      lead.phone
    );

    console.log(
      "PROJECT =",
      lead.project
    );

    console.log(
      "ASSIGNED TO =",
      assignedExecutive.email
    );

    console.log(
      "ASSIGNED NAME =",
      assignedExecutive.name
    );

    console.log(
      "========================================="
    );


    /* =====================================
       RESPONSE TO GOOGLE APPS SCRIPT
    ===================================== */

    return res.status(200).json({

      success:
        true,

      message:
        "Chatbot lead created and assigned successfully",

      leadId:
        lead._id,

      assigned_to:
        assignedExecutive.email,

      assigned_to_name:
        assignedExecutive.name

    });


  }

  catch (error) {

    /* =====================================
       ERROR HANDLING
    ===================================== */

    console.error(
      "========================================="
    );

    console.error(
      "❌ COLLECTCHAT WEBHOOK ERROR"
    );

    console.error(
      error
    );

    console.error(
      error.stack
    );

    console.error(
      "========================================="
    );


    return res.status(500).json({

      success:
        false,

      message:
        "Webhook failed",

      error:
        error.message

    });

  }

});

/* =========================================
   LOGIN
========================================= */

app.post("/api/login", loginLimiter, async (req, res) => {

  try {

    const {
      email,
      password
    } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        message: "Email & Password required ❌"
      });
    }


    const user = await User.findOne({
      email: email.toLowerCase().trim()
    }).select("+password");


    if (!user) {

      return res.status(401).json({
        message: "User not found ❌"
      });

    }

    const isMatch = await bcrypt.compare(
      password,
      user.password
    );

    if (!isMatch) {

      return res.status(401).json({
        message: "Wrong password ❌"
      });

    }

    if ((user.status || "").toLowerCase() !== "active") {

      return res.status(403).json({
        message: "User inactive ❌"
      });

    }


    /* =========================================
       ROLE
    ========================================= */

    const role =
      user.role?.toLowerCase();

    const isAdmin =
      role === "admin";

    /* =========================================
       LOGIN TIME CHECK
    ========================================= */

    if (!isAdmin) {

      const now = new Date();

      const indiaTime = new Date(

        now.toLocaleString("en-US", {
          timeZone: "Asia/Kolkata"
        })

      );

      const hour =
        indiaTime.getHours();

      if (hour < 10 || hour >= 19) {

        return res.status(403).json({

          message:
            "Login allowed only between 10 AM and 7 PM ❌"

        });

      }

    }

    const token = jwt.sign(

      {
        id: user._id,
        email: user.email,
        role
      },

      process.env.JWT_SECRET,

      {
        expiresIn: "7d",
        issuer: "crm-backend"
      }
    );

    res.json({

      token,

      user: {

        id: user._id,

        name: user.name,

        email: user.email,

        role,

        can_import:
          isAdmin || user.can_import,

        can_export:
          isAdmin || user.can_export,

        can_delete_lead:
          isAdmin || user.can_delete_lead,

      }

    });

  }


  catch (err) {

    console.log(err);

    res.status(500).json({
      message: "Login error ❌"
    });

  }

});


    app.post("/api/call/start", async (req, res) => {
  try {

    const {
      leadId,
      executive,
      phone
    } = req.body;

    const log = await CallLog.create({
      leadId,
      executive,
      phone,
      startedAt: new Date()
    });

    res.json(log);

  } catch (err) {
    res.status(500).json({
      error: err.message
    });
  }
});


app.post("/api/call/end", async (req, res) => {
  try {

    const {
      callId,
      status
    } = req.body;

    const call = await CallLog.findById(callId);

    if (!call) {
      return res.status(404).json({
        error: "Call not found"
      });
    }

    call.endedAt = new Date();

    call.status = status;

    call.duration = Math.floor(
      (call.endedAt - call.startedAt) / 1000
    );

    await call.save();

    res.json(call);

  } catch (err) {
    res.status(500).json({
      error: err.message
    });
  }
});


app.get("/api/call-history/:leadId", async (req, res) => {

  const logs = await CallLog.find({
    leadId: req.params.leadId
  }).sort({
    createdAt: -1
  });

  res.json(logs);

});



/* =========================================
   AUTH MIDDLEWARE
========================================= */

const auth = (req, res, next) => {

  try {

    const authHeader =
      req.headers.authorization;

    if (
      !authHeader ||
      !authHeader.startsWith("Bearer ")
    ) {

      return res.status(401).json({
        message: "No token ❌"
      });

    }

    const token =
      authHeader.split(" ")[1];

    if (!token || token === "null") {

      return res.status(401).json({
        message: "Invalid token ❌"
      });

    }

    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET
    );

    req.user = decoded;

    next();

  }

  catch (err) {
  console.error("JWT VERIFY ERROR:", err.name, err.message);

  return res.status(401).json({
    message: "Invalid token ❌"
  });
}

};

const adminOnly = (req, res, next) => {

  if (
    req.user.role !== "admin" &&
    req.user.role !== "superadmin"
  ) {
    return res.status(403).json({
      message: "Admin access only"
    });
  }

  next();
};

/* =========================================
   ADD USER
========================================= */

app.post("/api/add-user", auth, adminOnly, async (req, res) => {

  try {

    const {
      name,
      email,
      phone,
      password,
      role
    } = req.body;

    if (!password || password.length < 6) {
      return res.status(400).json({
        message: "Password must be at least 6 characters ❌"
      });
    }

    const exists = await User.findOne({

      email: email
        .toLowerCase()
        .trim()

    });

    if (exists) {

      return res.status(400).json({
        message: "User already exists ❌"
      });

    }

    const hash = await bcrypt.hash(
      password,
      10
    );

    const user = await User.create({

      name,

      email: email
        .toLowerCase()
        .trim(),

      phone,

      password: hash,

      role

    });

    res.json({

      message: "User added ✅",

      user

    });

  }

  catch (err) {

    console.log(err);

    res.status(500).json({
      message: "Add user error ❌"
    });

  }

});

/* =========================================
   BULK ADD USERS
========================================= */

app.post("/api/bulk-add-users", auth, adminOnly, async (req, res) => {

  try {

    const users = req.body;

    if (!Array.isArray(users)) {

      return res.status(400).json({
        message: "Array required ❌"
      });

    }

    let added = 0;
    let skipped = 0;

    for (const userData of users) {

      const {
        name,
        email,
        phone,
        password,
        role,
        can_import,
        can_export,
        can_delete_lead,
        can_access_project
      } = userData;
      if (
        !name ||
        !email ||
        !password ||
        password.length < 6
      ) {
        skipped++;
        continue;
      }
      const exists = await User.findOne({
        email: email.toLowerCase().trim()
      });

      if (exists) {

        skipped++;
        continue;

      }

      const hash = await bcrypt.hash(
        password,
        10
      );

      await User.create({

        name,

        email: email.toLowerCase().trim(),

        phone: phone || "",

        password: hash,

        role: role || "Executive",

        can_import:
          Boolean(can_import),

        can_export:
          Boolean(can_export),

        can_delete_lead:
          Boolean(can_delete_lead),

        can_access_project:
          Boolean(can_access_project)

      });

      added++;

    }

    res.json({

      success: true,

      message: "Bulk users added ✅",

      added,

      skipped

    });

  }

  catch (err) {

    console.log(err);

    res.status(500).json({


      message: "Bulk add failed ❌"
    });

  }

});
/* =========================================
   ALL LEADS
========================================= */

app.get("/api/all-leads", async (req, res) => {

  try {

    const leads = await Lead.find()
      .sort({ createdAt: -1 });

    res.json(leads);

  }

  catch (err) {

    console.log(err);

    res.status(500).json({
      message: "Server Error"
    });

  }

});


app.get("/api/new-leads", async (req, res) => {
  try {
    const page =
      parseInt(req.query.page) || 1;

    const limit =
      parseInt(req.query.limit) || 30;

    const skip =
      (page - 1) * limit;

    const leads = await Lead.find({
      status: "New"
    })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    const totalLeads =
      await Lead.countDocuments({
        status: "New"
      });

    res.json({
      leads,
      totalLeads,
      totalPages: Math.ceil(
        totalLeads / limit
      ),
      currentPage: page
    });
  } catch (err) {
    console.error(err);

    res.status(500).json({
      message:
        "Error fetching new leads"
    });
  }
});


/* =========================================
   EXPORT LEADS
   STREAMING EXCEL EXPORT
   MEMORY SAFE
========================================= */

app.post("/api/export-leads", async (req, res) => {

  try {

    const {
      email,
      role,
      filters = {},
      search = ""
    } = req.body;

    let query = {};

    const userRole =
      role?.toLowerCase();

    /* =========================================
       ROLE FILTER
    ========================================= */

    if (userRole === "executive") {

      query.assigned_to =
        email?.toLowerCase().trim();

    }

    if (userRole === "manager") {

      query.assigned_manager =
        email?.toLowerCase().trim();

    }


    /* =========================================
       STATUS - MULTIPLE
    ========================================= */

    if (
      Array.isArray(filters.status) &&
      filters.status.length > 0
    ) {

      const statuses =
        filters.status
          .map((s) =>
            typeof s === "object"
              ? s.value
              : s
          )
          .filter(Boolean);

      if (statuses.length > 0) {

        query.status = {
          $in: statuses
        };

      }

    }


    /* =========================================
       ASSIGNED TO
    ========================================= */

    if (
      Array.isArray(filters.assigned) &&
      filters.assigned.length > 0
    ) {

      const assignedEmails =
        filters.assigned
          .map((item) =>
            typeof item === "object"
              ? item.value
              : item
          )
          .filter(Boolean)
          .map((value) =>
            value.toLowerCase().trim()
          );

      if (assignedEmails.length > 0) {

        query.assigned_to = {
          $in: assignedEmails
        };

      }

    }

    else if (
      typeof filters.assigned === "string" &&
      filters.assigned.trim()
    ) {

      const assignedValue =
        filters.assigned
          .toLowerCase()
          .trim();


      /* =========================================
         UNASSIGNED
      ========================================= */

      if (
        assignedValue === "unassigned"
      ) {

        query.$or = [

          {
            assigned_to: {
              $exists: false
            }
          },

          {
            assigned_to: ""
          },

          {
            assigned_to: null
          }

        ];

      }

      else {

        query.assigned_to =
          assignedValue;

      }

    }


    /* =========================================
       CLOSING EXECUTIVE
    ========================================= */

    if (
      filters.closingExecutive
    ) {

      query.assigned_manager =
        new RegExp(
          filters.closingExecutive,
          "i"
        );

    }


    /* =========================================
       PROJECT
    ========================================= */

    if (
      filters.project
    ) {

      query.project =
        new RegExp(
          filters.project,
          "i"
        );

    }


    /* =========================================
       CAMPAIGN NAME
    ========================================= */

    if (
      filters.campaignName
    ) {

      query.meta_campaign_name =
        new RegExp(
          filters.campaignName,
          "i"
        );

    }


    /* =========================================
       CREATED DATE
    ========================================= */

    if (
      filters.createdFrom ||
      filters.createdTo
    ) {

      query.createdAt = {};

      if (
        filters.createdFrom
      ) {

        query.createdAt.$gte =
          new Date(
            `${filters.createdFrom}T00:00:00.000`
          );

      }

      if (
        filters.createdTo
      ) {

        query.createdAt.$lte =
          new Date(
            `${filters.createdTo}T23:59:59.999`
          );

      }

    }


    /* =========================================
       SEARCH
    ========================================= */

    if (
      search &&
      search.trim()
    ) {

      const searchRegex =
        search.trim();

      const searchConditions = [

        {
          name: {
            $regex: searchRegex,
            $options: "i"
          }
        },

        {
          phone: {
            $regex: searchRegex,
            $options: "i"
          }
        },

        {
          project: {
            $regex: searchRegex,
            $options: "i"
          }
        },

        {
          assigned_to: {
            $regex: searchRegex,
            $options: "i"
          }
        },

        {
          meta_campaign_name: {
            $regex: searchRegex,
            $options: "i"
          }
        }

      ];


      /* =========================================
         EXISTING $OR + SEARCH
      ========================================= */

      if (query.$or) {

        const existingOr =
          query.$or;

        delete query.$or;

        query.$and = [

          {
            $or: existingOr
          },

          {
            $or: searchConditions
          }

        ];

      }

      else {

        query.$or =
          searchConditions;

      }

    }


    /* =========================================
       DEBUG
    ========================================= */

    console.log(
      "================================="
    );

    console.log(
      "EXPORT FILTERS =",
      JSON.stringify(
        filters,
        null,
        2
      )
    );

    console.log(
      "EXPORT QUERY =",
      JSON.stringify(
        query,
        null,
        2
      )
    );

    console.log(
      "================================="
    );


    /* =========================
       CHECK LEADS BEFORE STREAM
    ========================= */

    const countForExport =
      await Lead.countDocuments(query);

    if (
      countForExport === 0
    ) {

      return res.status(404).json({

        message:
          "No Leads Found For Export"

      });

    }


    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );

    res.setHeader(
      "Content-Disposition",
      'attachment; filename="Pipeline_Leads.xlsx"'
    );


    /* =========================================
       CREATE STREAMING EXCEL WORKBOOK
    ========================================= */

    const workbook =
      new ExcelJS.stream.xlsx.WorkbookWriter({

        stream: res,

        useStyles: false,

        useSharedStrings: false

      });


    const worksheet =
      workbook.addWorksheet(
        "Pipeline"
      );


    /* =========================================
       EXCEL HEADERS
    ========================================= */

    worksheet.columns = [

      {
        header: "Name",
        key: "name",
        width: 25
      },

      {
        header: "Mobile",
        key: "phone",
        width: 16
      },

      {
      header: "Source",
      key: "source",
      width: 25
      },
      {
        header: "Status",
        key: "status",
        width: 20
      },

      {
        header: "Project",
        key: "project",
        width: 25
      },

      {
        header: "Description",
        key: "description",
        width: 40
      },

      {
        header: "Facebook Page",
        key: "facebookPage",
        width: 30
      },

      {
        header: "Campaign Name",
        key: "campaignName",
        width: 35
      },

      {
        header: "Created Date",
        key: "createdDate",
        width: 18
      },

      {
        header: "Assigned",
        key: "assigned",
        width: 30
      },

      {
        header: "Closing Officer",
        key: "closingOfficer",
        width: 25
      },

      {
        header: "Next Call",
        key: "nextCall",
        width: 18
      }

    ];


    /* =========================================
       MONGODB CURSOR
    ========================================= */

    const cursor =
      Lead.find(query)
        .sort({
          createdAt: -1
        })
        .select(
  "name phone source status project description meta_page_name meta_campaign_name createdAt assigned_to assigned_manager next_call_date"
)
        .lean()
        .cursor();


    /* =========================================
       STREAM LEADS DIRECTLY TO EXCEL
    ========================================= */

    let count = 0;

    for await (
      const lead of cursor
    ) {

      count++;


      worksheet.addRow({

        name:
          lead.name || "",

        phone:
          lead.phone || "",

        status:
          lead.status || "",

        source:
          lead.source || "",

        project:
          lead.project || "",

        description:
          lead.description || "",

        facebookPage:
          lead.meta_page_name || "",

        campaignName:
          lead.meta_campaign_name || "",

        createdDate:
          lead.createdAt
            ? new Date(
                lead.createdAt
              ).toLocaleDateString(
                "en-GB"
              )
            : "-",

        assigned:
          lead.assigned_to || "-",

        closingOfficer:
          lead.assigned_manager || "-",

        nextCall:
          lead.next_call_date
            ? new Date(
                lead.next_call_date
              ).toLocaleDateString(
                "en-GB"
              )
            : "-"

      }).commit();


      /* =========================================
         LOG EVERY 5000 LEADS
      ========================================= */

      if (
        count % 5000 === 0
      ) {

        console.log(
          "EXPORT PROGRESS =",
          count
        );

      }

    }


    /* =========================================
       NO DATA
    ========================================= */

    if (
      count === 0
    ) {

      await cursor.close();

      return res.status(404).json({

        message:
          "No Leads Found For Export"

      });

    }


    /* =========================================
       FINISH EXCEL
    ========================================= */

    await worksheet.commit();

    await workbook.commit();


    console.log(
      "================================="
    );

    console.log(
      "EXPORT LEADS COUNT =",
      count
    );

    console.log(
      "EXPORT COMPLETED ✅"
    );

    console.log(
      "================================="
    );


  }

  catch (err) {

    console.error(
      "EXPORT LEADS ERROR =",
      err
    );


    if (
      !res.headersSent
    ) {

      res.status(500).json({

        message:
          "Export Failed",

        error:
          err.message

      });

    }

  }

});

/* =========================================
   GET USERS
========================================= */

app.get("/api/all-users", auth, async (req, res) => {
  try {

    const users = await User.find()
      .select("-password");

    res.json(users);

  }

  catch {

    res.status(500).json({
      message: "Fetch users error ❌"
    });

  }

});

/* ================= UPDATE USER ================= */

app.put("/api/update-user/:id", async (req, res) => {

   console.log("UPDATE BODY =", req.body);
  try {

    const updateData = {
      name: req.body.name,
      email: req.body.email,
      role: req.body.role,
      birth_date: req.body.birth_date
    };

    if (
      req.body.newPassword &&
      req.body.newPassword.trim() !== ""
    ) {

      const bcrypt =
        require("bcryptjs");

      updateData.password =
        await bcrypt.hash(
          req.body.newPassword,
          10
        );

      updateData.passwordChangedAt =
        new Date();
    }

    const user =
      await User.findByIdAndUpdate(
        req.params.id,
        updateData,
        { new: true }
      );

    res.json(user);

  } catch (err) {

    console.log(err);

    res.status(500).json({
      message: "Update failed"
    });

  }

});

app.get("/api/attending-officers", async (req, res) => {

  try {

    const users = await User.find({

      email: {
        $in: [

          "suvarna@zaminwale.com",
          "sreeniwas@zaminwale.com",

          "harsh@zaminwale.com",
          "avdhut@zaminwale.com",
          "chaitanya@zaminwale.com",
          "yash@zaminwale.com"

        ]
      }

    }).select("name email");

    res.json(users);

  }

  catch (err) {

    res.status(500).json({
      message: "Error"
    });

  }

});
/* =========================================
   GET MANAGERS
========================================= */

app.get("/api/managers", async (req, res) => {

  try {

    const managers = await User.find({
      role: /manager/i
    }).select("name email");

    res.json(managers);

  }

  catch (err) {

    console.log(err);

    res.status(500).json({
      message: "Managers fetch error ❌"
    });

  }

});



/* =========================================
   CSV UPLOAD
========================================= */

app.post(
  "/api/upload",
  auth,
  upload.single("file"),

  async (req, res) => {

    let inserted = 0;
    let duplicateLeads = [];
    let assignedExecutives = {};

    try {

      if (!req.file) {

        return res.status(400).json({
          message: "File missing ❌"
        });

      }

      const assigned_to = req.body
        .assigned_to
        ?.toLowerCase()
        .trim();

      const created_by =
        req.body.created_by || "";

      const rows = [];

      fs.createReadStream(req.file.path)

        .pipe(csv())

        .on("data", (data) => {
          rows.push(data);
        })

        .on("end", async () => {

          try {

            let inserted = 0;
            let duplicateLeads = [];

           for (const data of rows) {

  if (!data["Phone"]) continue;

  const phone = normalizePhone(
    data["Phone"]
  );

  /* =========================
     DUPLICATE CHECK
  ========================= */

  const existingLead = await Lead.findOne({
    phone
  });

  if (existingLead) {

    duplicateLeads.push({


      phone,

      name:
        existingLead.name || "",

      project:
        existingLead.project || "",

      assigned_to:
        existingLead.assigned_to || "",

      status:
        existingLead.status || "New"

    });

    continue;
  }
 
/* =====================================
   COUNT LEADS PER EXECUTIVE
===================================== */

if (leadAssignedTo) {

  if (!assignedExecutives[leadAssignedTo]) {

    assignedExecutives[leadAssignedTo] = 0;

  }

  assignedExecutives[leadAssignedTo]++;

}


inserted++;



}       

fs.unlinkSync(
              req.file.path
            );

            res.json({

              success: true,

              message:
                "Upload Success ✅",

              inserted,

              duplicates:
                duplicateLeads

            });

          }

          catch (err) {

            console.log(err);

            res.status(500).json({

              message:
                "Database save failed ❌"

            });

          }

        });

    }

    catch (err) {

      console.log(err);

      res.status(500).json({
        message: "Upload failed ❌"
      });

    }

  }

);



/* =========================================
   SEARCH CLIENT
========================================= */

app.get(
  "/api/search-client/:search",

  async (req, res) => {

    try {

      const search = req.params.search.trim();

      const lead = await Lead.findOne({

        $or: [

          {
            phone: normalizePhone(search)
          },

          {
            name: {
              $regex: search,
              $options: "i"
            }
          }

        ]

      });

      if (!lead) {

        return res.status(404).json({
          message: "Client not found ❌"
        });

      }

      res.json(lead);

    }

    catch (err) {

      console.log(err);

      res.status(500).json({
        message: "Search error ❌"
      });

    }

  }

);

app.get("/api/search-visit/:search", async (req, res) => {
  try {

    const search = req.params.search.trim();

    const visits = await Visit.find({

      $or: [
        { mobile: normalizePhone(search) },
        {
          clientName: {
            $regex: search,
            $options: "i"
          }
        }
      ]

    }).populate("attendedManager");

    res.json(visits);

  } catch (err) {

    console.log(err);

    res.status(500).json({
      message: "Search Error"
    });

  }
});

/* =========================================
   SEARCH CLIENT BY NAME
========================================= */

app.get(
  "/api/search-client-name/:name",

  async (req, res) => {

    try {

      const search =
        decodeURIComponent(
          req.params.name
        );

      console.log(
        "Searching:",
        search
      );

      const leads =
        await Lead.find({

          name: {
            $regex: search,
            $options: "i"
          }

        }).limit(10);

      console.log(
        "Results:",
        leads.length
      );

      res.json(leads);

    }

    catch (err) {

      console.log(err);

      res.status(500).json({
        message: "Search error ❌"
      });

    }

  }

);
/* =========================================
   SEARCH LEAD BY NAME OR MOBILE
========================================= */

app.get("/api/search-lead/:search", async (req, res) => {

  const search = req.params.search.trim();

  const leads = await Lead.find({

    $or: [

      {
        name: {
          $regex: search,
          $options: "i"
        }
      },

      {
        phone: normalizePhone(search)
      }

    ]

  });



  const data = leads.map((lead) => ({

    _id: lead._id,

    clientName: lead.name,

    mobile: lead.phone,

    project: lead.project || "-",

    clientType: "Old",

    visitStatus: lead.status || "-",

    bookingStatus: "PENDING",

    attendedManager: {
      name: lead.assignedTo || "-"
    },

    calling_by: lead.assignedTo || "-",

    remark: lead.remark || "-",

    createdAt: lead.createdAt

  }));

  res.json(data);

});


/* =========================================
   SEARCH SUGGESTIONS
========================================= */

app.get("/api/search-suggestions/:search", async (req, res) => {

  try {

    const search = req.params.search.trim();

    const phone = normalizePhone(search);

    let query = {};

    /* ---------- Mobile Search ---------- */

    if (phone) {

      query.phone = {

        $regex: phone,
        $options: "i"

      };

    }

    /* ---------- Name Search ---------- */

    else {

      query.name = {

        $regex: search,
        $options: "i"

      };

    }

    const leads = await Lead.find(query)

      .select("name phone")

      .limit(10);

    res.json(

      leads.map((lead) => ({

        _id: lead._id,

        name: lead.name,

        phone: lead.phone

      }))

    );

  }

  catch (err) {

    console.log(err);

    res.status(500).json([]);

  }

});

/* =========================================
   SEARCH CLIENT BY NAME OR MOBILE
========================================= */

app.get("/api/search-client-details/:search", async (req, res) => {

  try {

    const search = req.params.search.trim();

    const phone = normalizePhone(search);

    let lead = null;

    /* ---------- Find Lead ---------- */

    if (phone) {

      lead = await Lead.findOne({
        phone: phone
      });

    }

    if (!lead) {

      lead = await Lead.findOne({
        name: {
          $regex: `^${search}$`,
          $options: "i"
        }
      });

    }

    if (!lead) {

      lead = await Lead.findOne({
        name: {
          $regex: search,
          $options: "i"
        }
      });

    }

    if (!lead) {

      return res.status(404).json({
        message: "Client not found"
      });

    }

    /* ---------- Find Visit ---------- */

    const visit = await Visit.findOne({

      $or: [

        {
          mobile: lead.phone
        },

        {
          clientName: {
            $regex: `^${lead.name}$`,
            $options: "i"
          }
        }

      ]

    }).populate("attendedManager", "name");

    /* ---------- Visit Found ---------- */

    if (visit) {

      return res.json({

        _id: visit._id,

        clientName: visit.clientName,

        mobile: visit.mobile,

        project: visit.project,

        clientType: visit.clientType,

        visitStatus: visit.visitStatus,

        bookingStatus: visit.bookingStatus,

        attendedManager: visit.attendedManager,

        assigned_manager: visit.assigned_manager,

        assigned_to: visit.assigned_to,

        assignedTo: visit.assignedTo,

        calling_by: visit.calling_by,

        department: visit.department,

        source: visit.source,

        status: visit.status,

        remark: visit.remark,

        createdAt: visit.createdAt

      });

    }

    /* ---------- Visit Not Found ---------- */

    return res.json({

      _id: lead._id,

      clientName: lead.name,

      mobile: lead.phone,

      project: lead.project,

      clientType: lead.visit_created ? "Old" : "New",

      visitStatus: lead.visit_status || "-",

      bookingStatus:
        lead.booking_status ||
        (lead.visit_status === "BOOKED"
          ? "BOOKED"
          : "PENDING"),

      attendedManager: {

        _id: lead.assigned_to || "",

        name:
          lead.assigned_manager ||
          lead.assignedTo ||
          "-"

      },

      assigned_manager:
        lead.assigned_manager || "",

      assigned_to:
        lead.assigned_to || "",

      assignedTo:
        lead.assignedTo || "",

      calling_by:
        lead.calling_by ||
        lead.assignedTo ||
        "-",

      department:
        lead.department || "",

      source:
        lead.source || "",

      status:
        lead.status || "New",

      remark:
        lead.executive_remark ||
        lead.remark ||
        "-",

      createdAt:
        lead.created_date ||
        lead.createdAt

    });

  }

  catch (err) {

    console.log(err);

    res.status(500).json({

      message: "Search Error"

    });

  }

});



/* =========================================
   CREATE VISIT
========================================= */

app.post("/api/create-visit", async (req, res) => {
  try {
    const {
      leadId,
      clientName,
      mobile,
      project,
      visitDate,
      clientType,
      attendedManager,
      receptionUser,
      visitStatus,
      bookingStatus,
      calling_by,
      attended_by,
      site_visit_by,
      closing_by,
      remark,
      regarding,
      assigned_manager,
      department,
      source,
      assigned_to,
      status
    } = req.body;

    /* =====================================
       VALIDATION
    ===================================== */

    if (!clientName || !mobile) {
      return res.status(400).json({
        success: false,
        message: "Client Name and Mobile are required"
      });
    }

    const allowedClientTypes = ["New", "Old", "Other"];
    const finalClientType = String(clientType || "New").trim();

    if (!allowedClientTypes.includes(finalClientType)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Client Type. Select New, Old or Other."
      });
    }

    /* =====================================
       FIND MANAGER
    ===================================== */

    let manager = null;

    if (attendedManager) {
      manager = await User.findById(attendedManager);
    }

    /* =====================================
       NORMALIZE MOBILE
    ===================================== */

    const normalizedMobile = normalizePhone(mobile);

    if (!normalizedMobile) {
      return res.status(400).json({
        success: false,
        message: "Invalid Mobile Number"
      });
    }

    /* =====================================
       FIND EXISTING CALLING LEAD
    ===================================== */

    const existingLead = await Lead.findOne({
      phone: normalizedMobile
    });

    /* =====================================
       PREPARE VISIT DATA
    ===================================== */

    const finalCallingBy = Array.isArray(calling_by)
      ? calling_by
      : calling_by ? [calling_by] : [];

    let finalAttendedBy = Array.isArray(attended_by)
      ? attended_by
      : attended_by ? [attended_by] : [];

    const finalSiteVisitBy = Array.isArray(site_visit_by)
      ? site_visit_by
      : site_visit_by ? [site_visit_by] : [];

    const finalClosingBy = Array.isArray(closing_by)
      ? closing_by
      : closing_by ? [closing_by] : [];

/* =====================================
   GET ALL SELECTED EXECUTIVE EMAILS
   SITE VISIT + ATTENDING + CLOSING
===================================== */

const allSelectedValues = [
  ...finalSiteVisitBy,
  ...finalAttendedBy,
  ...finalClosingBy
]
  .map(value => String(value).trim().toLowerCase())
  .filter(Boolean);



const selectedUsers = await User.find({
  email: {
    $in: allSelectedValues
  }
}).select("name email");

const finalVisibleTo = [
  ...new Set(
    selectedUsers
      .map(user => user.email?.toLowerCase().trim())
      .filter(Boolean)
  )
];

console.log("ALL SELECTED EXECUTIVES:", finalVisibleTo);

    let finalAssignedTo = assigned_to || "";

    let finalManager =
      manager?.email ||
      assigned_manager ||
      "";

    let finalDepartment = department || "";
    let finalSource = source || "";

 
/* =====================================
   SITE VISIT BY - OPTIONAL
   DATABASE USER OR MANUAL NAME
===================================== */

const siteVisitValue = String(
  finalSiteVisitBy[0] || ""
).trim();

let siteVisitExecutive = null;

// Only look up MongoDB user when selected value is an email
if (siteVisitValue && siteVisitValue.includes("@")) {
  siteVisitExecutive = await User.findOne({
    email: siteVisitValue.toLowerCase()
  });
}

// Assign lead only when a real MongoDB user is selected
if (siteVisitExecutive) {
  finalAssignedTo = siteVisitExecutive.email;
} else {
  finalAssignedTo = existingLead?.assigned_to || assigned_to || "";
}


    /* =====================================
       PRESERVE EXISTING LEAD DETAILS
    ===================================== */

    if (existingLead) {
      console.log("EXISTING CALLING LEAD FOUND:", existingLead._id);

      if (
        finalAttendedBy.length === 0 &&
        Array.isArray(existingLead.attended_by)
      ) {
        finalAttendedBy = existingLead.attended_by;
      }

      if (existingLead.assigned_manager) {
        finalManager = existingLead.assigned_manager;
      }

      if (existingLead.department) {
        finalDepartment = existingLead.department;
      }

      if (existingLead.source) {
        finalSource = existingLead.source;
      }
    }

    /* =====================================
       CREATE SEPARATE VISIT
    ===================================== */

    const visit = await Visit.create({
      leadId: existingLead
        ? existingLead._id
        : leadId || null,

      clientName: String(clientName).trim(),

      mobile: normalizedMobile,

      project: project || "",

      visitDate: visitDate || new Date(),

      clientType: finalClientType,

      attendedManager: attendedManager || null,

      receptionUser: receptionUser || null,

      visitStatus: visitStatus || "IN_OFFICE",

      bookingStatus: bookingStatus || "PENDING",

      calling_by: finalCallingBy,

      attended_by: finalAttendedBy,

      site_visit_by: finalSiteVisitBy,

      closing_by: finalClosingBy,

      remark: remark || "",

      regarding: regarding || "",

      assigned_manager: finalManager,

      department: finalDepartment,

      source: finalSource,

      assigned_to: finalAssignedTo,

      status: status || "New"
    });

  /* =====================================
   EXISTING LEAD:
   UPDATE SAME LEAD, NO DUPLICATE
===================================== */

if (existingLead) {

  // Update assignment only when actual MongoDB user is selected
  if (siteVisitExecutive) {
    existingLead.assignedTo = siteVisitExecutive.name;
    existingLead.assigned_to = siteVisitExecutive.email;
    existingLead.assigned_to_email = siteVisitExecutive.email;
    existingLead.executive_email = siteVisitExecutive.email;
  }

  existingLead.status = "Site Visit Done";

  // Add all selected executives without removing old visibility
  existingLead.visible_to = [
    ...new Set([
      ...(existingLead.visible_to || []),
      ...finalVisibleTo
    ])
  ];

  existingLead.visit_created = true;
  existingLead.visit_status = visitStatus || "IN_OFFICE";

  existingLead.site_visit_by = finalSiteVisitBy;
  existingLead.attended_by = finalAttendedBy;
  existingLead.closing_by = finalClosingBy;

  await existingLead.save();

  console.log(
    "EXISTING LEAD ASSIGNED TO:",
    siteVisitExecutive?.email || "Existing assignment preserved"
  );
}

/* =====================================
       NEW WALK-IN:
       CREATE ONE RECEPTION LEAD
    ===================================== */

    if (!existingLead) {
      const newReceptionLead = await Lead.create({
        name: String(clientName).trim(),

        phone: normalizedMobile,

        project: project || "",

        visitDate: visitDate || new Date(),

        source: source || "Visit",

        status: "Site Visit Done",

        clientType: finalClientType,

        assigned_manager:
          manager?.email ||
          assigned_manager ||
          "",

        visit_created: true,

        visit_status: visitStatus || "IN_OFFICE",

        created_by: "Reception",

        department: department || "",

  assignedTo: siteVisitExecutive?.name || "",

assigned_to: siteVisitExecutive?.email || "",

assigned_to_email: siteVisitExecutive?.email || "",

executive_email: siteVisitExecutive?.email || "",
        attended_by: finalAttendedBy,

        site_visit_by: finalSiteVisitBy,

        closing_by: finalClosingBy,

        visible_to: finalVisibleTo
      });

      /* LINK VISIT TO NEW LEAD */

      visit.leadId = newReceptionLead._id;
      visit.assigned_to = siteVisitExecutive?.email || "";

      await visit.save();

    console.log(
  "NEW WALK-IN ASSIGNED TO:",
  siteVisitExecutive?.email || "No Site Visit Executive"
);
    }

    /* =====================================
       SUCCESS RESPONSE
    ===================================== */

    console.log("VISIT CREATED:", visit._id);
    console.log("LINKED LEAD:", visit.leadId);
    console.log("SAVED CLIENT TYPE:", visit.clientType);

    return res.status(201).json({
      success: true,

      message: existingLead
        ? "Existing Lead + Separate Reception Visit created"
        : "New Reception Lead + Visit created",

      visit
    });

  } catch (err) {
    console.error("CREATE VISIT ERROR:", err);

    return res.status(500).json({
      success: false,
      message: "Visit create failed",
      error: err.message
    });
  }
});


/* =========================================
   GET ALL VISITS
========================================= */

app.get(
  "/api/visits",

  async (req, res) => {

    try {

      const visits = await Visit.find()

        .populate(
          "attendedManager",
          "name email"
        )

        .populate(
          "receptionUser",
          "name email"
        )

        .sort({
          createdAt: -1
        });

      res.json(visits);

    }

    catch (err) {

      console.log(err);

      res.status(500).json({
        message: "Visits fetch failed ❌"
      });

    }

  }

);


/* =========================================
   UPDATE VISIT
========================================= */

app.put("/api/update-visit/:id", async (req, res) => {

  try {

    const {
      clientName,
      mobile,
      project,
      visitDate,
      clientType,
      department,
      source,
      assigned_to,
      status,
      visitStatus,
      bookingStatus,
      remark,
      attendedManager
    } = req.body;

    /* =====================================
       VALIDATE VISIT ID
    ===================================== */

    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Visit ID"
      });
    }

    /* =====================================
       FIND EXISTING VISIT
    ===================================== */

    const existingVisit = await Visit.findById(req.params.id);

    if (!existingVisit) {
      return res.status(404).json({
        success: false,
        message: "Visit not found"
      });
    }

    /* =====================================
       NORMALIZE STATUS
    ===================================== */

    const finalStatus = Array.isArray(status)
      ? status[0]
      : status;

    /* =====================================
       PREPARE VISIT UPDATE
    ===================================== */

    const updateData = {};

    if (clientName !== undefined)
      updateData.clientName = clientName;

    if (mobile !== undefined)
      updateData.mobile = mobile;

    if (project !== undefined)
      updateData.project = project;

    if (visitDate !== undefined) {
      updateData.visitDate =
        visitDate === "" ? null : visitDate;
    }

    if (clientType !== undefined)
      updateData.clientType = clientType;

    if (department !== undefined)
      updateData.department = department;

    if (source !== undefined)
      updateData.source = source;

    if (assigned_to !== undefined)
      updateData.assigned_to = assigned_to;

    if (finalStatus !== undefined)
      updateData.status = finalStatus;

    if (visitStatus !== undefined)
      updateData.visitStatus = visitStatus;

    if (bookingStatus !== undefined)
      updateData.bookingStatus = bookingStatus;

    if (remark !== undefined)
      updateData.remark = remark;

    if (attendedManager !== undefined) {
      updateData.attendedManager =
        attendedManager === "" ? null : attendedManager;
    }

    /* =====================================
       UPDATE VISIT
    ===================================== */

    const updated = await Visit.findByIdAndUpdate(
      req.params.id,
      { $set: updateData },
      {
        new: true,
        runValidators: true
      }
    );

    /* =====================================
       UPDATE RELATED LEAD
    ===================================== */

    const finalMobile =
      mobile !== undefined
        ? normalizePhone(mobile)
        : normalizePhone(existingVisit.mobile);

    if (finalMobile) {

      const leadUpdate = {};

      if (clientName !== undefined)
        leadUpdate.name = clientName;

      if (project !== undefined)
        leadUpdate.project = project;

      if (department !== undefined)
        leadUpdate.department = department;

      if (source !== undefined)
        leadUpdate.source = source;

      if (assigned_to !== undefined) {
        leadUpdate.assigned_to = assigned_to;
        leadUpdate.assigned_to_email = assigned_to;
      }

      if (finalStatus !== undefined)
        leadUpdate.status = finalStatus;

      if (visitStatus !== undefined)
        leadUpdate.visit_status = visitStatus;

      if (visitDate !== undefined)
        leadUpdate.visitDate = visitDate === "" ? null : visitDate;

      if (remark !== undefined)
        leadUpdate.remark = remark;

      leadUpdate.visit_created = true;

      await Lead.findOneAndUpdate(
        {
          phone: finalMobile
        },
        {
          $set: leadUpdate
        },
        {
          new: true,
          runValidators: true
        }
      );

    }

    /* =====================================
       SUCCESS RESPONSE
    ===================================== */

    return res.json({
      success: true,
      message: "Visit updated successfully",
      visit: updated
    });

  }

  catch (err) {

    console.error(
      "UPDATE VISIT ERROR ❌",
      err
    );

    return res.status(500).json({
      success: false,
      message: "Visit update failed",
      error: err.message
    });

  }

});

/* =========================================
   GET VISIT ENTRIES
========================================= */

app.get(
  "/api/visit-entries",

  async (req, res) => {

    try {

      const visits =
        await Visit.find()

          .sort({
            createdAt: -1
          });

      res.json(visits);

    }

    catch (err) {

      console.log(err);

      res.status(500).json({

        message:
          "Visit fetch error ❌"

      });

    }

  }

);

/* =========================================
   BULK UPDATE
========================================= */

app.post(
  "/api/bulk-update",
  upload.single("file"),

  async (req, res) => {

    try {

      if (!req.file) {
        return res.status(400).json({
          message: "File missing ❌"
        });
      }

      const results = [];

      fs.createReadStream(req.file.path)

        .pipe(csv())

        .on("data", (row) => {

          // EMPTY ROW SKIP
          if (
            !row.phone &&
            !row.Phone &&
            !row.PHONE
          ) {
            return;
          }

          results.push(row);

        })

        .on("end", async () => {

          try {

            let updated = 0;
            let skipped = 0;
            let duplicates = [];

            for (const row of results) {

             /* ======================================
              CLEAN PHONE
               ====================================== */

const rawPhone =
  row["phone"] ||
  row["Phone"] ||
  row["PHONE"] ||
  "";

const phone = normalizePhone(rawPhone);

console.log("INSERT PHONE =>", phone);

/* ======================================
   DUPLICATE CHECK
====================================== */

const projectName =
  row["Enquiry"] ||
  row["Project"] ||
  "";

const existingLead = await Lead.findOne({

  phone,

  project: {
    $regex: new RegExp(
      `^${projectName.trim()}$`,
      "i"
    )
  }

});

if (existingLead) {

duplicates.push({
  phone,

  name:
    existingLead.name ||
    row["name"] ||
    row["Name"] ||
    "No Name",

  email:
    existingLead.email || "",

  project:
    existingLead.project ||
    row["Project"] ||
    row["Enquiry"] ||
    "Unknown Project",

  assigned_to:
  existingLead.assigned_to_email ||
  existingLead.assigned_to ||
  "Unassigned",

  status:
    existingLead.status || "New"

});
  skipped++;

  continue;
}

const newLead = await Lead.create({
  name: row["name"] || "",
  phone: normalizePhone(rawPhone),
  email: row["Email"] || "",
  source: row["Lead Source"] || "",
  subSource: row["Sub Source"] || "",

  project:
    row["Enquiry"] ||
    row["Project"] ||
    "",

  status:
    row["Lead Status"] || "New",

  assigned_to:
    row["assigned_to"]
      ?.toLowerCase()
      ?.trim() || "",

  assignedDate: new Date(),

  closingExecutive:
    row["Closing Executive"] || "",

  description:
    row["Description"] || ""
});


/* ======================================
   REALTIME LEAD ASSIGNMENT NOTIFICATION
====================================== */

const executiveEmail =
  row["assigned_to"]
    ?.toLowerCase()
    ?.trim();

if (executiveEmail) {

io.to(`executive_${executiveEmail}`).emit(
  "new-leads-assigned",
  {
    count: 1,
    lead: newLead,
    message: "New lead assigned to you"
  }
);


  console.log(
    "Lead notification sent to:",
    executiveEmail
  );
}
        updated++;
            }

            if (fs.existsSync(req.file.path)) {
              fs.unlinkSync(req.file.path);
            }
            res.json({

              success: true,

              updated,

              skipped,

              duplicates

            });
          }

          catch (err) {

            console.log("BULK UPDATE INNER ERROR ❌", err);

            res.status(500).json({
              message: err.message
            });

          }

        });

    }

    catch (err) {

      console.log("BULK UPDATE ERROR ❌", err);

      res.status(500).json({
        message: err.message
      });

    }

  }

);


/* =========================================
   ASSIGN MANAGER
========================================= */

app.put(
  "/api/assign-manager/:id",
  async (req, res) => {

    try {

      const { managerId } = req.body;

      const visit = await Visit.findByIdAndUpdate(

        req.params.id,

        {
          attendedManager: managerId
        },

        {
          new: true
        }

      ).populate(
        "attendedManager",
        "name email"
      );

      res.json({

        message: "Manager Assigned ✅",

        visit

      });

    }

    catch (err) {

      console.log(err);

      res.status(500).json({

        message: "Assign manager error ❌"

      });

    }

  }

);



/* =========================================
   AFFORDABLE LIFE WEBSITE ENQUIRY
   AUTO ASSIGNMENT
========================================= */

app.post("/api/affordable-website-enquiry", async (req, res) => {

  try {

    const {
      name,
      phone,
      email,
      interest,
      project,
      message
    } = req.body;

    // REQUIRED VALIDATION
    if (!name || !phone || !project) {
      return res.status(400).json({
        success: false,
        message: "Name, Phone and Project are required"
      });
    }

    const cleanPhone = normalizePhone(phone);

    if (!cleanPhone || cleanPhone.length !== 10) {
      return res.status(400).json({
        success: false,
        message: "Valid 10 digit mobile number required"
      });
    }

    // DUPLICATE CHECK
    const existingLead = await Lead.findOne({
      phone: cleanPhone
    });

    if (existingLead) {
      return res.status(200).json({
        success: true,
        duplicate: true,
        message: "This mobile number already exists",
        leadId: existingLead._id
      });
    }

    // AFFORDABLE LIFE EXECUTIVE
    const assignedEmail = "affordable@zaminwale.in";

    const assignedUser = await User.findOne({
      email: assignedEmail,
      status: "active"
    });

    if (!assignedUser) {
      return res.status(500).json({
        success: false,
        message: "Affordable Life assigned user not found or inactive"
      });
    }

    // CREATE LEAD
    const lead = await Lead.create({

      name: String(name).trim(),

      phone: cleanPhone,

      email: email || "",

      project: String(project).trim(),

      source: "Website",

      subSource: "Affordable Life Website",

      status: "New",

      description:
        `Interested In: ${interest || ""}\nMessage: ${message || ""}`,

      assignedTo: assignedEmail,

      assigned_to: assignedEmail,

      assigned_to_email: assignedEmail,

      assignedDate: new Date(),

      created_by: "Website",

      created_date: new Date()

    });

    // REALTIME NOTIFICATION
    io.to(`executive_${assignedEmail}`).emit("new-lead", {
      leadId: lead._id,
      name: lead.name,
      phone: lead.phone,
      project: lead.project,
      source: "Website",
      assigned_to: assignedEmail
    });

    return res.status(201).json({
      success: true,
      message: "Website enquiry created successfully",
      leadId: lead._id,
      project: lead.project,
      assigned_to: assignedEmail
    });

  } catch (error) {

    console.error("AFFORDABLE WEBSITE ENQUIRY ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Website enquiry failed"
    });

  }

});


/* =========================================
   ADD LEAD
========================================= */
app.post("/api/add-lead", async (req, res) => {
  try {
    const {
      name,
      phone,
      email,
      source,
      subSource,
      project,
      status,
      assignedTo,
      assigned_to_email,
      closingExecutive,
      description,
      remark,
      next_call_date
    } = req.body;

    /* REQUIRED ONLY */

    if (!name || !phone) {

      return res.status(400).json({
        message: "Name & Phone required ❌"
      });

    }

const cleanPhone = normalizePhone(phone);


/* =========================================
   AUTO PROJECT
========================================= */

const finalProject =
  project && String(project).trim()
    ? String(project).trim()
    : [
        "jyoti@zaminwale.com",
        "vrushali@zaminwale.com",
        "rakhi@zaminwale.com",
        "manisha@zaminwale.com"
      ].includes(
        String(
          assigned_to_email || assignedTo || ""
        )
          .toLowerCase()
          .trim()
      )
      ? "Mahamumbai"
      : "";


const lead = await Lead.create({

      name: name.trim(),


      phone: cleanPhone,

      email: email || "",

      source: source || "",

      subSource: subSource || "",

   project: finalProject,

      status: status || "New",

      assignedTo:
   assignedTo || "",

   assigned_to:
  assigned_to_email
    ?.toLowerCase()
    ?.trim() ||

  assignedTo
    ?.toLowerCase()
    ?.trim() ||

  "",

assigned_to_email:
  assigned_to_email
    ?.toLowerCase()
    ?.trim() ||

  assignedTo
    ?.toLowerCase()
    ?.trim() ||

  "",
      executive_email:
  req.body.executive_email
    ?.toLowerCase()
    ?.trim() || "",

      closingExecutive:
        closingExecutive || "",

      description:
        description || "",

      remark:
        remark || "",

      next_call_date:
        next_call_date || null,

      created_by:
        closingExecutive || "Executive"

    });

    res.json({

      success: true,

      message: "Lead added ✅",

      lead

    });
  }

  catch (err) {

    console.log(err);

    if (err.code === 11000) {

      return res.status(400).json({
        message: "Phone already exists ❌"
      });

    }

    res.status(500).json({
      message: "Add lead failed ❌"
    });

  }

});
/* =========================================
   EXECUTIVE LEADS
========================================= */

app.get("/api/executive-leads", async (req, res) => {

  try {

    const email = req.query.email
      ?.toLowerCase()
      .trim();

    const leads = await Lead.find({

      $or: [
        { assigned_to: email },
        { assigned_to_email: email }
      ]

    }).sort({

      createdAt: -1

    });

    res.json(leads);

  }

  catch (err) {

    console.log(err);

    res.status(500).json({
      message: "Fetch error ❌"
    });

  }

});

/* =========================================
   MY LEADS
========================================= */

app.get("/api/my-leads", async (req, res) => {

  try {

    const email = req.query.email
      ?.toLowerCase()
      .trim();

    if (!email) {

      return res.status(400).json({
        message: "Email is required"
      });

    }

    const user = await User.findOne(
      {
        email
      },
      {
        name: 1
      }
    ).lean();

    const userName =
      user?.name || "";

    const leads = await Lead.find({

      $or: [

        {
          executive_email: email
        },

        {
          assigned_to: email
        },

        {
          assigned_to_email: email
        },

        {
          closingExecutive: userName
        }

      ]

    })
    .sort({
      createdAt: -1
    })
    .lean();

    res.json(leads);

  }

  catch (err) {

    console.error(
      "MY LEADS ERROR:",
      err
    );

    res.status(500).json({
      message: "Server Error"
    });

  }

});

/* =========================================
   GET ALL USERS
========================================= */

app.get("/api/users", async (req, res) => {

  try {

    const users = await User.find(
      {},
      {
        password: 0
      }
    );

    res.json(users);

  } catch (err) {

    console.log(err);

    res.status(500).json({
      message: "Server Error ❌"
    });

  }

});


/* =========================================
   MANAGER CLIENTS
========================================= */

app.get("/api/manager-clients", async (req, res) => {

  try {

    const email =
      req.query.email
        ?.toLowerCase()
        .trim();

    const user =
      await User.findOne({
        email
      });

    const leads =
      await Lead.find({

        $or: [

          {
            assigned_to_email:
              email
          },

          {
            assignedTo:
              user?.name
          }

        ]

      }).sort({
        createdAt: -1
      });

    res.json(leads);

  }

  catch (err) {

    console.log(err);

    res.status(500).json({
      message: "Server Error"
    });

  }

});


/* =========================================
   UPDATE STATUS
========================================= */

app.put("/api/update-status/:id", async (req, res) => {

  try {

    const leadId = req.params.id;

    const {
      status,
      remark = "",
      followup_date = null,
      visitDate = null,
      visit_created = false,
      executive_email = ""
    } = req.body;

    console.log("=================================");
    console.log("STATUS UPDATE REQUEST");
    console.log("LEAD ID :", leadId);
    console.log("NEW STATUS :", status);
    console.log("=================================");

    if (!leadId) {
      return res.status(400).json({
        success: false,
        message: "Lead ID is required"
      });
    }

    if (!status) {
      return res.status(400).json({
        success: false,
        message: "Status is required"
      });
    }

    /* ===============================
       FIND LEAD FIRST
    =============================== */

    const lead = await Lead.findById(leadId);

    if (!lead) {

      console.log("❌ LEAD NOT FOUND");

      return res.status(404).json({
        success: false,
        message: "Lead not found"
      });

    }

    console.log(
      "OLD STATUS :",
      lead.status
    );

    /* ===============================
       UPDATE DOCUMENT
    =============================== */

    lead.status = status;

    lead.remark = remark;

    lead.followup_date =
      followup_date || null;

    lead.visitDate =
      visitDate || null;

    lead.visit_created =
      Boolean(visit_created);

    lead.last_activity_by =
      executive_email || "";

    lead.last_activity_date =
      new Date();
  

        
    /* ===============================
   STATUS HISTORY
=============================== */

lead.status_history =
  lead.status_history || [];

lead.status_history.push({
  status: status,
  updated_by: executive_email || "",
  updated_at: new Date()
});

    /* ===============================
       SAVE
    =============================== */

    await lead.save();

    console.log(
      "NEW STATUS :",
      lead.status
    );

    console.log(
      "✅ STATUS SAVED IN MONGODB"
    );

    console.log("=================================");

    return res.status(200).json({

      success: true,

      message:
        "Status updated successfully",

      lead

    });

  }

  catch (error) {

    console.error(
      "❌ UPDATE STATUS ERROR"
    );

    console.error(
      error
    );

    return res.status(500).json({

      success: false,

      message:
        "Status update failed",

      error:
        error.message

    });

  }

});


/* =========================================
   GET ALL CAMPAIGN NAMES
   PIPELINE DROPDOWN
========================================= */

app.post("/api/campaign-names", async (req, res) => {

  try {

    const { email, role } = req.body;

    const userRole = role?.toLowerCase().trim();

    let query = {};

    // EXECUTIVE
    if (userRole === "executive") {

      query.assigned_to = email?.toLowerCase().trim();

    }

    // RECEPTION
    else if (userRole === "reception") {

      // Same visibility as filter-leads
    }

    // MANAGER
    else if (userRole === "manager") {

      query.assigned_manager = email?.toLowerCase().trim();

    }

    // ADMIN / OTHER ROLES
    else {

      query.created_by = {
        $ne: "Reception"
      };

    }

    const campaignNames = await Lead.distinct(
      "meta_campaign_name",
      {
        ...query,
        meta_campaign_name: {
          $exists: true,
          $nin: ["", null]
        }
      }
    );

    const cleanCampaignNames = campaignNames
      .map(name => String(name).trim())
      .filter(Boolean);

    const uniqueCampaignNames = [
      ...new Set(cleanCampaignNames)
    ].sort((a, b) => a.localeCompare(b));

    res.json({
      success: true,
      data: uniqueCampaignNames
    });

  } catch (err) {

    console.error("CAMPAIGN NAMES ERROR:", err);

    res.status(500).json({
      success: false,
      message: "Failed to fetch campaign names"
    });

  }

});

/* =========================================
   FILTER LEADS
========================================= */

app.post(
  "/api/filter-leads",
  async (req, res) => {

    try {

      const {
        email,
        role,
        page = 1,
        filters = {},
        search = ""
      } = req.body;

      const limit = 10;
      const skip = (page - 1) * limit;
      let query = {};
    
// =========================================
// ROLE FILTER
// =========================================

const userRole = role?.toLowerCase().trim();
if (userRole === "executive") {
  query.assigned_to = email
    ?.toLowerCase()
    .trim();

}
else if (userRole === "reception") {
}
else {

  query.created_by = {
    $ne: "Reception"
  };

}

// =========================================
// MANAGER FILTER
// =========================================

if (userRole === "manager") {

  query.assigned_manager =
    email
      ?.toLowerCase()
      .trim();

}

      // =========================================
      // STATUS FILTER
      // =========================================

      if (
        filters.status &&
        filters.status.length > 0
      ) {

        query.status = {
          $in: filters.status.map(
            (s) => s.value
          )
        };

      }

      // =========================================
      // ASSIGNED TO FILTER
      // =========================================

      if (
        filters.assigned &&
        filters.assigned.length > 0
      ) {

        query.assigned_to = {
          $in: filters.assigned.map(
            (u) =>
              u.value
                .toLowerCase()
                .trim()
          )
        };

      }

      // =========================================
      // PROJECT FILTER
      // =========================================

      if (filters.project) {

        query.project =
          new RegExp(
            filters.project,
            "i"
          );

      }

      // =========================================
// CAMPAIGN NAME FILTER
// =========================================

if (filters.campaignName) {

  query.meta_campaign_name =
    new RegExp(
      filters.campaignName,
      "i"
    );

}

      // =========================================
      // CREATED DATE FILTER
      // =========================================

      if (
        filters.createdFrom ||
        filters.createdTo
      ) {

        query.createdAt = {};

        if (filters.createdFrom) {

          query.createdAt.$gte =
            new Date(
              filters.createdFrom
            );

        }

        if (filters.createdTo) {

          const toDate =
            new Date(
              filters.createdTo
            );

          toDate.setHours(
            23,
            59,
            59,
            999
          );

          query.createdAt.$lte =
            toDate;

        }

      }

      // =========================================
      // SEARCH
      // =========================================

      if (search && search.trim()) {

        const searchValue =
          search.trim();

        query.$or = [

          {
            name: {
              $regex: searchValue,
              $options: "i"
            }
          },

          {
            phone: {
              $regex: searchValue,
              $options: "i"
            }
          },

          {
            source: {
              $regex: searchValue,
              $options: "i"
            }
          },

          {
            project: {
              $regex: searchValue,
              $options: "i"
            }
          },

          {
            status: {
              $regex: searchValue,
              $options: "i"
            }
          },

          {
            assigned_to: {
              $regex: searchValue,
              $options: "i"
            }
          },

          {
            assigned_manager: {
              $regex: searchValue,
              $options: "i"
            }
          }
          ,  {
    meta_campaign_name: {
      $regex: searchValue,
      $options: "i"
    }
  }
        ];

      }

      // =========================================
      // FILTERED TOTAL
      // =========================================

      const total =
        await Lead.countDocuments(
          query
        );

        // =========================================
// CRM CREATED LEADS COUNT
// CREATED FROM -> CREATED TO
// =========================================

let createdDateQuery = {
  created_by: {
    $ne: "Reception"
  }
};

// =========================================
// CREATED FROM DATE
// =========================================

if (filters.createdFrom) {

  createdDateQuery.createdAt = {
    $gte: new Date(
      filters.createdFrom
    )
  };

}

// =========================================
// CREATED TO DATE
// =========================================

if (filters.createdTo) {

  const endDate =
    new Date(
      filters.createdTo
    );

  endDate.setHours(
    23,
    59,
    59,
    999
  );

  if (!createdDateQuery.createdAt) {

    createdDateQuery.createdAt = {};

  }

  createdDateQuery.createdAt.$lte =
    endDate;

}

// =========================================
// FINAL CRM CREATED LEADS COUNT
// =========================================

const createdLeadsCount =
  await Lead.countDocuments(
    createdDateQuery
  );

      
      // =========================================
      // 🔥 ALL DATABASE LEADS
      // =========================================
      // This gives complete MongoDB lead count
      // Example: 10425

      const totalAllLeads =
        await Lead.countDocuments({});

      // =========================================
      // HOT LEADS
      // =========================================

      const hotLeads =
        await Lead.countDocuments({
          ...query,
          status: "Interested"
        });

      // =========================================
      // NEW LEADS
      // =========================================

      const newLeads =
        await Lead.countDocuments({
          ...query,
          status: "New"
        });

      // =========================================
      // BOOKED LEADS
      // =========================================

      const bookedLeads =
        await Lead.countDocuments({
          ...query,
          status: "Booked"
        });

      // =========================================
      // INACTIVE LEADS
      // =========================================

      const inactiveLeads =
        await Lead.countDocuments({
          ...query,
          status: "Not Interested"
        });

      // =========================================
      // TODAY FOLLOWUPS
      // =========================================

      const today = new Date();

      today.setHours(
        0,
        0,
        0,
        0
      );

      const tomorrow =
        new Date(today);

      tomorrow.setDate(
        tomorrow.getDate() + 1
      );

      const todayFollowups =
        await Lead.countDocuments({
          ...query,

          next_call_date: {
            $gte: today,
            $lt: tomorrow
          }

        });

        // =========================================
// FILTERED ASSIGNED LEADS COUNT
// CREATED FROM / CREATED TO
// =========================================

let assignedDateQuery = {
  created_by: {
    $ne: "Reception"
  }
};

// =========================================
// ROLE FILTER FOR ASSIGNED COUNT
// =========================================

if (userRole === "executive") {

  assignedDateQuery.assigned_to =
    email
      ?.toLowerCase()
      .trim();

}

if (userRole === "manager") {

  assignedDateQuery.assigned_manager =
    email
      ?.toLowerCase()
      .trim();

}

// =========================================
// ASSIGNED DATE FILTER
// =========================================

if (
  filters.createdFrom ||
  filters.createdTo
) {

  assignedDateQuery.assignedDate = {};

  // FROM DATE
  if (filters.createdFrom) {

    assignedDateQuery.assignedDate.$gte =
      new Date(
        filters.createdFrom
      );

  }

  // TO DATE
  if (filters.createdTo) {

    const assignedToDate =
      new Date(
        filters.createdTo
      );

    assignedToDate.setHours(
      23,
      59,
      59,
      999
    );

    assignedDateQuery.assignedDate.$lte =
      assignedToDate;

  }

}


      // =========================================
      // BACKLOG
      // =========================================

     const backlog = await Lead.countDocuments({
  ...query,
  status: {
    $nin: [
      "Interested",
      "Booked",
      "Site Visit Planned",
      "Site Visit Done"
    ]
  }
});

      // =========================================
      // FETCH PAGINATED LEADS
      // =========================================

      const leads =
        await Lead.find(query)

          .sort({
            _id: -1
          })

          .skip(skip)

          .limit(limit);

      // =========================================
      // RESPONSE
      // =========================================

      res.json({

        data: leads,


        // Filtered count
        total,
        createdLeadsCount,
    
         // ⭐ Filtered Leads Card Count
           filteredLeadsCount: total,

        // Pagination
        totalPages:
          Math.ceil(
            total / limit
          ),

        // 🔥 ALL DATABASE LEADS
        totalAllLeads,

        // Stats
        totalLeads:
          totalAllLeads,

        hotLeads,

        newLeads,

        bookedLeads,

        inactiveLeads,

        todayFollowups,

        backlog

      });

    }

    catch (err) {

      console.error(
        "FILTER LEADS ERROR =",
        err
      );

      res.status(500).json({

        message:
          err.message

      });

    }

  }
);


app.get("/api/all-leads", async (req, res) => {
  try {

    const leads = await Lead.find({})
      .sort({ createdAt: -1 });

    res.json(leads);

  } catch (err) {

    console.log(err);

    res.status(500).json({
      message: "Error fetching leads"
    });

  }
});

/* =========================================
   CAMPAIGN REPORT OPTIONS
========================================= */

app.get("/api/campaign-reports/options", async (req, res) => {

  try {

    // ======================================
    // CAMPAIGNS
    // ======================================

    const campaigns = await Lead.aggregate([

      {
        $project: {

          campaign_id: {
            $cond: [
              {
                $and: [
                  {
                    $ne: [
                      "$meta_campaign_id",
                      null
                    ]
                  },
                  {
                    $ne: [
                      "$meta_campaign_id",
                      ""
                    ]
                  }
                ]
              },

              "$meta_campaign_id",

              "$campaign_id"
            ]
          },


          campaign_name: {
            $cond: [
              {
                $and: [
                  {
                    $ne: [
                      "$meta_campaign_name",
                      null
                    ]
                  },
                  {
                    $ne: [
                      "$meta_campaign_name",
                      ""
                    ]
                  }
                ]
              },

              "$meta_campaign_name",

              "$campaign_name"
            ]
          }

        }
      },


      // फक्त actual campaign असलेले records
      {
        $match: {

          campaign_name: {
            $exists: true,
            $ne: ""
          }

        }

      },


      // duplicate campaigns remove
      {
        $group: {

          _id: {

            campaign_id:
              "$campaign_id",

            campaign_name:
              "$campaign_name"

          }

        }

      },


      {
        $sort: {
          "_id.campaign_name": 1
        }
      }

    ]);


    // ======================================
    // PROJECTS
    // ======================================

    const projects =
      await Lead.distinct("project", {

        project: {
          $exists: true,
          $ne: ""
        }

      });


    const cleanProjects =
      projects
        .map((project) =>
          String(project || "").trim()
        )
        .filter(Boolean)
        .sort();


    // ======================================
    // EXECUTIVES
    // ======================================

    const executives =
      await User.find(
        {
          email: {
            $exists: true,
            $ne: ""
          }
        },
        {
          name: 1,
          email: 1,
          username: 1,
          userName: 1
        }
      )
        .sort({
          name: 1
        })
        .lean();


    // ======================================
    // FINAL RESPONSE
    // ======================================

    res.json({

      campaigns:
        campaigns.map((item) => ({

          campaign_id:
            item._id?.campaign_id || "",

          campaign_name:
            item._id?.campaign_name || ""

        })),

      projects:
        cleanProjects,

      executives:
        executives

    });

  } catch (error) {

    console.error(
      "CAMPAIGN REPORT OPTIONS ERROR:",
      error
    );

    res.status(500).json({

      message:
        "Error loading campaign report options",

      error:
        error.message

    });

  }

});



/* =========================================
   CAMPAIGN REPORT
========================================= */

app.get("/api/campaign-reports", async (req, res) => {

  try {

    const {

      fromDate,
      toDate,
      campaign,
      project,
      executive,
      status

    } = req.query;



    // ======================================
    // BASE MATCH
    // ======================================

    const match = {

      created_by: {
        $ne: "Reception"
      }

    };



    // ======================================
    // DATE FILTER
    // ======================================

    if (fromDate || toDate) {

      match.createdAt = {};


      if (fromDate) {

        const from =
          new Date(
            `${fromDate}T00:00:00+05:30`
          );

        match.createdAt.$gte = from;

      }


      if (toDate) {

        const to =
          new Date(
            `${toDate}T23:59:59.999+05:30`
          );

        match.createdAt.$lte = to;

      }

    }



    // ======================================
    // CAMPAIGN FILTER
    // ======================================

    if (campaign) {

      match.$or = [

        {
          meta_campaign_id:
            campaign
        },

        {
          campaign_id:
            campaign
        },

        {
          meta_campaign_name: {
            $regex:
              campaign,
            $options: "i"
          }
        },

        {
          campaign_name: {
            $regex:
              campaign,
            $options: "i"
          }
        }

      ];

    }



    // ======================================
    // PROJECT FILTER
    // ======================================

    if (project) {

      match.project = {

        $regex:
          project,

        $options:
          "i"

      };

    }



    // ======================================
    // EXECUTIVE FILTER
    // ======================================

    if (executive) {

      match.assigned_to =
        String(executive)
          .trim()
          .toLowerCase();

    }



    // ======================================
    // STATUS FILTER
    // ======================================

    if (status) {

      match.status =
        status;

    }



    // ======================================
    // SUMMARY
    // ======================================

    const summaryData =
      await Lead.aggregate([

        {
          $match:
            match
        },


        {
          $group: {

            _id:
              null,


            totalLeads: {
              $sum:
                1
            },


            connected: {

              $sum: {

                $cond: [

                  {
                    $eq: [
                      "$status",
                      "Connected"
                    ]
                  },

                  1,

                  0

                ]

              }

            },


            interested: {

              $sum: {

                $cond: [

                  {
                    $in: [

                      "$status",

                      [
                        "Interested",
                        "Very Interested"
                      ]

                    ]

                  },

                  1,

                  0

                ]

              }

            },


            siteVisit: {

              $sum: {

                $cond: [

                  {
                    $in: [

                      "$status",

                      [
                        "Site Visit Done",
                        "Office Visit"
                      ]

                    ]

                  },

                  1,

                  0

                ]

              }

            },


            negotiation: {

              $sum: {

                $cond: [

                  {
                    $eq: [
                      "$status",
                      "Negotiation"
                    ]
                  },

                  1,

                  0

                ]

              }

            },


            booked: {

              $sum: {

                $cond: [

                  {
                    $eq: [
                      "$status",
                      "Booked"
                    ]
                  },

                  1,

                  0

                ]

              }

            }

          }

        }

      ]);



    const summary =
      summaryData[0] || {

        totalLeads:
          0,

        connected:
          0,

        interested:
          0,

        siteVisit:
          0,

        negotiation:
          0,

        booked:
          0

      };



    // ======================================
    // CAMPAIGN PERFORMANCE
    // ======================================

    const campaignResult =
      await Lead.aggregate([

        {
          $match:
            match
        },


        // ==================================
        // NORMALIZE CAMPAIGN FIELDS
        // ==================================

        {
          $project: {

            campaign_id: {

              $cond: [

                {
                  $and: [

                    {
                      $ne: [
                        "$meta_campaign_id",
                        null
                      ]
                    },

                    {
                      $ne: [
                        "$meta_campaign_id",
                        ""
                      ]
                    }

                  ]

                },

                "$meta_campaign_id",

                "$campaign_id"

              ]

            },


            campaign_name: {

              $cond: [

                {
                  $and: [

                    {
                      $ne: [
                        "$meta_campaign_name",
                        null
                      ]
                    },

                    {
                      $ne: [
                        "$meta_campaign_name",
                        ""
                      ]
                    }

                  ]

                },

                "$meta_campaign_name",

                "$campaign_name"

              ]

            },


            project: {
              $ifNull: [
                "$project",
                ""
              ]
            },


            status:
              1

          }

        },


        // ==================================
        // GROUP BY CAMPAIGN + PROJECT
        // ==================================

        {
          $group: {

            _id: {

              campaign_id:
                "$campaign_id",

              campaign_name:
                "$campaign_name",

              project:
                "$project"

            },


            leads: {
              $sum:
                1
            },


            connected: {

              $sum: {

                $cond: [

                  {
                    $eq: [
                      "$status",
                      "Connected"
                    ]
                  },

                  1,

                  0

                ]

              }

            },


            interested: {

              $sum: {

                $cond: [

                  {
                    $in: [

                      "$status",

                      [
                        "Interested",
                        "Very Interested"
                      ]

                    ]

                  },

                  1,

                  0

                ]

              }

            },


            followUp: {

              $sum: {

                $cond: [

                  {
                    $eq: [
                      "$status",
                      "Follow Up"
                    ]
                  },

                  1,

                  0

                ]

              }

            },


            siteVisit: {

              $sum: {

                $cond: [

                  {
                    $in: [

                      "$status",

                      [
                        "Site Visit Done",
                        "Office Visit"
                      ]

                    ]

                  },

                  1,

                  0

                ]

              }

            },


            negotiation: {

              $sum: {

                $cond: [

                  {
                    $eq: [
                      "$status",
                      "Negotiation"
                    ]
                  },

                  1,

                  0

                ]

              }

            },


            booked: {

              $sum: {

                $cond: [

                  {
                    $eq: [
                      "$status",
                      "Booked"
                    ]
                  },

                  1,

                  0

                ]

              }

            }

          }

        },


        // ==================================
        // FINAL CAMPAIGN DATA
        // ==================================

        {
          $project: {

            _id:
              0,


            campaign_id:
              "$_id.campaign_id",


            campaign_name: {

              $cond: [

                {
                  $ne: [
                    "$_id.campaign_name",
                    ""
                  ]
                },

                "$_id.campaign_name",

                "No Campaign"

              ]

            },


            project:
              "$_id.project",


            leads:
              1,


            connected:
              1,


            interested:
              1,


            followUp:
              1,


            siteVisit:
              1,


            negotiation:
              1,


            booked:
              1,


            conversion: {

              $cond: [

                {
                  $gt: [
                    "$leads",
                    0
                  ]
                },


                {

                  $multiply: [

                    {

                      $divide: [

                        "$booked",

                        "$leads"

                      ]

                    },

                    100

                  ]

                },


                0

              ]

            }

          }

        },


        {
          $sort: {
            leads:
              -1
          }
        }

      ]);



    // ======================================
    // EXECUTIVE PERFORMANCE
    // ======================================

    const executiveResult =
      await Lead.aggregate([

        {
          $match:
            match
        },


        {
          $group: {

            _id:
              "$assigned_to",


            leads: {
              $sum:
                1
            },


            connected: {

              $sum: {

                $cond: [

                  {
                    $eq: [
                      "$status",
                      "Connected"
                    ]
                  },

                  1,

                  0

                ]

              }

            },


            interested: {

              $sum: {

                $cond: [

                  {
                    $in: [

                      "$status",

                      [
                        "Interested",
                        "Very Interested"
                      ]

                    ]

                  },

                  1,

                  0

                ]

              }

            },


            followUp: {

              $sum: {

                $cond: [

                  {
                    $eq: [
                      "$status",
                      "Follow Up"
                    ]
                  },

                  1,

                  0

                ]

              }

            },


            siteVisit: {

              $sum: {

                $cond: [

                  {
                    $in: [

                      "$status",

                      [
                        "Site Visit Done",
                        "Office Visit"
                      ]

                    ]

                  },

                  1,

                  0

                ]

              }

            },


            negotiation: {

              $sum: {

                $cond: [

                  {
                    $eq: [
                      "$status",
                      "Negotiation"
                    ]
                  },

                  1,

                  0

                ]

              }

            },


            booked: {

              $sum: {

                $cond: [

                  {
                    $eq: [
                      "$status",
                      "Booked"
                    ]
                  },

                  1,

                  0

                ]

              }

            }

          }

        },


        // blank executive remove
        {
          $match: {

            _id: {
              $exists:
                true,

              $ne:
                null,

              $ne:
                ""

            }

          }

        },


        {
          $project: {

            _id:
              0,


            email:
              "$_id",


            name:
              "$_id",


            leads:
              1,


            connected:
              1,


            interested:
              1,


            followUp:
              1,


            siteVisit:
              1,


            negotiation:
              1,


            booked:
              1,


            conversion: {

              $cond: [

                {
                  $gt: [
                    "$leads",
                    0
                  ]
                },


                {

                  $multiply: [

                    {

                      $divide: [

                        "$booked",

                        "$leads"

                      ]

                    },

                    100

                  ]

                },


                0

              ]

            }

          }

        },


        {
          $sort: {
            leads:
              -1
          }
        }

      ]);



    // ======================================
    // DAILY PERFORMANCE
    // ======================================

    const dailyResult =
      await Lead.aggregate([

        {
          $match:
            match
        },


        {
          $group: {

            _id: {

              $dateToString: {

                format:
                  "%Y-%m-%d",

                date:
                  "$createdAt",

                timezone:
                  "Asia/Kolkata"

              }

            },


            leads: {
              $sum:
                1
            },


            connected: {

              $sum: {

                $cond: [

                  {
                    $eq: [
                      "$status",
                      "Connected"
                    ]
                  },

                  1,

                  0

                ]

              }

            },


            interested: {

              $sum: {

                $cond: [

                  {
                    $in: [

                      "$status",

                      [
                        "Interested",
                        "Very Interested"
                      ]

                    ]

                  },

                  1,

                  0

                ]

              }

            },


            siteVisit: {

              $sum: {

                $cond: [

                  {
                    $in: [

                      "$status",

                      [
                        "Site Visit Done",
                        "Office Visit"
                      ]

                    ]

                  },

                  1,

                  0

                ]

              }

            },


            negotiation: {

              $sum: {

                $cond: [

                  {
                    $eq: [
                      "$status",
                      "Negotiation"
                    ]
                  },

                  1,

                  0

                ]

              }

            },


            booked: {

              $sum: {

                $cond: [

                  {
                    $eq: [
                      "$status",
                      "Booked"
                    ]
                  },

                  1,

                  0

                ]

              }

            }

          }

        },


        {
          $project: {

            _id:
              0,


            date:
              "$_id",


            leads:
              1,


            connected:
              1,


            interested:
              1,


            siteVisit:
              1,


            negotiation:
              1,


            booked:
              1

          }

        },


        {
          $sort: {
            date:
              -1
          }
        }

      ]);



    // ======================================
    // FINAL RESPONSE
    // ======================================

    res.json({

      success:
        true,


      summary: {

        totalLeads:
          summary.totalLeads || 0,

        connected:
          summary.connected || 0,

        interested:
          summary.interested || 0,

        siteVisit:
          summary.siteVisit || 0,

        negotiation:
          summary.negotiation || 0,

        booked:
          summary.booked || 0

      },


      campaigns:
        campaignResult,


      executives:
        executiveResult,


      daily:
        dailyResult

    });

  } catch (error) {

    console.error(
      "CAMPAIGN REPORT ERROR:",
      error
    );

    res.status(500).json({

      message:
        "Error loading campaign report",

      error:
        error.message

    });

  }

});

/* =========================================
   CAMPAIGN REPORT
========================================= */

app.get("/api/campaign-reports", async (req, res) => {

  try {

    const {
      fromDate,
      toDate,
      campaign,
      project,
      executive,
      status
    } = req.query;


    /* ======================================
       BASE MATCH
    ====================================== */

    let match = {
      created_by: {
        $ne: "Reception"
      }
    };


    /* ======================================
       DATE FILTER
    ====================================== */

    if (fromDate || toDate) {

      match.createdAt = {};

      if (fromDate) {

        const from = new Date(fromDate);
        from.setHours(0, 0, 0, 0);

        match.createdAt.$gte = from;

      }

      if (toDate) {

        const to = new Date(toDate);
        to.setHours(23, 59, 59, 999);

        match.createdAt.$lte = to;

      }

    }


    /* ======================================
       CAMPAIGN FILTER
    ====================================== */

    if (campaign) {

      match.$or = [
        {
          campaign_id: campaign
        },
        {
          meta_campaign_id: campaign
        },
        {
          campaign_name: {
            $regex: campaign,
            $options: "i"
          }
        },
        {
          meta_campaign_name: {
            $regex: campaign,
            $options: "i"
          }
        }
      ];

    }


    /* ======================================
       PROJECT FILTER
    ====================================== */

    if (project) {

      match.project = {
        $regex: project,
        $options: "i"
      };

    }


    /* ======================================
       EXECUTIVE FILTER
    ====================================== */

    if (executive) {

      match.assigned_to = executive
        .toLowerCase()
        .trim();

    }


    /* ======================================
       STATUS FILTER
    ====================================== */

    if (status) {

      match.status = status;

    }


    /* ======================================
       SUMMARY
    ====================================== */

    const summaryData = await Lead.aggregate([

      {
        $match: match
      },

      {
        $group: {

          _id: null,

          totalLeads: {
            $sum: 1
          },

          connected: {
            $sum: {
              $cond: [
                {
                  $in: [
                    "$status",
                    [
                      "Connected",
                      "Interested",
                      "Very Interested",
                      "Follow Up",
                      "Site Visit Done",
                      "Office Visit",
                      "Negotiation",
                      "Booked"
                    ]
                  ]
                },
                1,
                0
              ]
            }
          },

          interested: {
            $sum: {
              $cond: [
                {
                  $in: [
                    "$status",
                    [
                      "Interested",
                      "Very Interested"
                    ]
                  ]
                },
                1,
                0
              ]
            }
          },

          siteVisit: {
            $sum: {
              $cond: [
                {
                  $in: [
                    "$status",
                    [
                      "Site Visit Done",
                      "Office Visit"
                    ]
                  ]
                },
                1,
                0
              ]
            }
          },

          negotiation: {
            $sum: {
              $cond: [
                {
                  $eq: [
                    "$status",
                    "Negotiation"
                  ]
                },
                1,
                0
              ]
            }
          },

          booked: {
            $sum: {
              $cond: [
                {
                  $eq: [
                    "$status",
                    "Booked"
                  ]
                },
                1,
                0
              ]
            }
          }

        }

      }

    ]);


    /* ======================================
       CAMPAIGN PERFORMANCE
    ====================================== */

    const campaignData = await Lead.aggregate([

      {
        $match: match
      },

      {
        $project: {

          campaign_id: {
            $cond: [
              {
                $ne: [
                  "$meta_campaign_id",
                  ""
                ]
              },
              "$meta_campaign_id",
              "$campaign_id"
            ]
          },

          campaign_name: {
            $cond: [
              {
                $ne: [
                  "$meta_campaign_name",
                  ""
                ]
              },
              "$meta_campaign_name",
              "$campaign_name"
            ]
          },

          project: 1,
          status: 1

        }

      },

      {
        $group: {

          _id: {
            campaign_id: "$campaign_id",
            campaign_name: "$campaign_name",
            project: "$project"
          },

          leads: {
            $sum: 1
          },

          connected: {
            $sum: {
              $cond: [
                {
                  $in: [
                    "$status",
                    [
                      "Connected",
                      "Interested",
                      "Very Interested",
                      "Follow Up",
                      "Site Visit Done",
                      "Office Visit",
                      "Negotiation",
                      "Booked"
                    ]
                  ]
                },
                1,
                0
              ]
            }
          },

          interested: {
            $sum: {
              $cond: [
                {
                  $in: [
                    "$status",
                    [
                      "Interested",
                      "Very Interested"
                    ]
                  ]
                },
                1,
                0
              ]
            }
          },

          followUp: {
            $sum: {
              $cond: [
                {
                  $eq: [
                    "$status",
                    "Follow Up"
                  ]
                },
                1,
                0
              ]
            }
          },

          siteVisit: {
            $sum: {
              $cond: [
                {
                  $in: [
                    "$status",
                    [
                      "Site Visit Done",
                      "Office Visit",
                      "Site Visit"
                    ]
                  ]
                },
                1,
                0
              ]
            }
          },

          booked: {
            $sum: {
              $cond: [
                {
                  $eq: [
                    "$status",
                    "Booked"
                  ]
                },
                1,
                0
              ]
            }
          }

        }

      },

      {
        $project: {

          _id: 0,

          campaign_id: "$_id.campaign_id",

          campaign_name: {
            $cond: [
              {
                $ne: [
                  "$_id.campaign_name",
                  ""
                ]
              },
              "$_id.campaign_name",
              "No Campaign"
            ]
          },

          project: "$_id.project",

          leads: 1,
          connected: 1,
          interested: 1,
          followUp: 1,
          siteVisit: 1,
          booked: 1,

          conversion: {
            $cond: [
              {
                $gt: [
                  "$leads",
                  0
                ]
              },
              {
                $multiply: [
                  {
                    $divide: [
                      "$booked",
                      "$leads"
                    ]
                  },
                  100
                ]
              },
              0
            ]
          }

        }

      },

      {
        $sort: {
          leads: -1
        }
      }

    ]);


    /* ======================================
       EXECUTIVE PERFORMANCE
    ====================================== */

    const executiveData = await Lead.aggregate([

      {
        $match: match
      },

      {
        $group: {

          _id: "$assigned_to",

          leads: {
            $sum: 1
          },

          connected: {
            $sum: {
              $cond: [
                {
                  $in: [
                    "$status",
                    [
                      "Connected",
                      "Interested",
                      "Very Interested",
                      "Follow Up",
                      "Site Visit Done",
                      "Office Visit",
                      "Negotiation",
                      "Booked"
                    ]
                  ]
                },
                1,
                0
              ]
            }
          },

          interested: {
            $sum: {
              $cond: [
                {
                  $in: [
                    "$status",
                    [
                      "Interested",
                      "Very Interested"
                    ]
                  ]
                },
                1,
                0
              ]
            }
          },

          followUp: {
            $sum: {
              $cond: [
                {
                  $eq: [
                    "$status",
                    "Follow Up"
                  ]
                },
                1,
                0
              ]
            }
          },

          siteVisit: {
            $sum: {
              $cond: [
                {
                  $in: [
                    "$status",
                    [
                      "Site Visit Done",
                      "Office Visit"
                    ]
                  ]
                },
                1,
                0
              ]
            }
          },

          negotiation: {
            $sum: {
              $cond: [
                {
                  $eq: [
                    "$status",
                    "Negotiation"
                  ]
                },
                1,
                0
              ]
            }
          },

          booked: {
            $sum: {
              $cond: [
                {
                  $eq: [
                    "$status",
                    "Booked"
                  ]
                },
                1,
                0
              ]
            }
          }

        }

      },

      {
        $project: {

          _id: 0,

          email: "$_id",

          leads: 1,
          connected: 1,
          interested: 1,
          followUp: 1,
          siteVisit: 1,
          negotiation: 1,
          booked: 1,

          conversion: {
            $cond: [
              {
                $gt: [
                  "$leads",
                  0
                ]
              },
              {
                $multiply: [
                  {
                    $divide: [
                      "$booked",
                      "$leads"
                    ]
                  },
                  100
                ]
              },
              0
            ]
          }

        }

      },

      {
        $sort: {
          leads: -1
        }
      }

    ]);


    /* ======================================
       GET USER NAMES
    ====================================== */

    const users = await User.find(
      {},
      {
        name: 1,
        email: 1,
        username: 1
      }
    );

    const executivesWithNames =
      executiveData.map(item => {

        const user =
          users.find(
            u =>
              String(u.email || "")
                .toLowerCase() ===
              String(item.email || "")
                .toLowerCase()
          );

        return {

          ...item,

          name:
            user?.name ||
            user?.username ||
            item.email ||
            "—"

        };

      });


    /* ======================================
       DAILY REPORT
    ====================================== */

    const dailyData = await Lead.aggregate([

      {
        $match: match
      },

      {
        $group: {

          _id: {
            year: {
              $year: "$createdAt"
            },

            month: {
              $month: "$createdAt"
            },

            day: {
              $dayOfMonth: "$createdAt"
            }

          },

          leads: {
            $sum: 1
          },

          connected: {
            $sum: {
              $cond: [
                {
                  $in: [
                    "$status",
                    [
                      "Connected",
                      "Interested",
                      "Very Interested",
                      "Follow Up",
                      "Site Visit Done",
                      "Office Visit",
                      "Negotiation",
                      "Booked"
                    ]
                  ]
                },
                1,
                0
              ]
            }
          },

          interested: {
            $sum: {
              $cond: [
                {
                  $in: [
                    "$status",
                    [
                      "Interested",
                      "Very Interested"
                    ]
                  ]
                },
                1,
                0
              ]
            }
          },

          siteVisit: {
            $sum: {
              $cond: [
                {
                  $in: [
                    "$status",
                    [
                      "Site Visit Done",
                      "Office Visit"
                    ]
                  ]
                },
                1,
                0
              ]
            }
          },

          negotiation: {
            $sum: {
              $cond: [
                {
                  $eq: [
                    "$status",
                    "Negotiation"
                  ]
                },
                1,
                0
              ]
            }
          },

          booked: {
            $sum: {
              $cond: [
                {
                  $eq: [
                    "$status",
                    "Booked"
                  ]
                },
                1,
                0
              ]
            }
          }

        }

      },

      {
        $sort: {
          "_id.year": 1,
          "_id.month": 1,
          "_id.day": 1
        }
      }

    ]);


    const daily = dailyData.map(item => {

      const date =
        `${item._id.year}-${String(
          item._id.month
        ).padStart(2, "0")}-${String(
          item._id.day
        ).padStart(2, "0")}`;

      return {

        date,

        leads:
          item.leads || 0,

        connected:
          item.connected || 0,

        interested:
          item.interested || 0,

        siteVisit:
          item.siteVisit || 0,

        negotiation:
          item.negotiation || 0,

        booked:
          item.booked || 0

      };

    });


    /* ======================================
       FINAL RESPONSE
    ====================================== */

    res.json({

      summary:
        summaryData[0] || {
          totalLeads: 0,
          connected: 0,
          interested: 0,
          siteVisit: 0,
          negotiation: 0,
          booked: 0
        },

      campaigns:
        campaignData,

      executives:
        executivesWithNames,

      daily

    });

  } catch (error) {

    console.error(
      "CAMPAIGN REPORT ERROR:",
      error
    );

    res.status(500).json({
      message: "Error generating campaign report"
    });

  }

});


/* =========================================
   CAMPAIGN REPORT EXPORT
========================================= */

app.get(
  "/api/campaign-reports/export",
  async (req, res) => {

    try {

      const {
        fromDate,
        toDate,
        campaign,
        project,
        executive,
        status
      } = req.query;

      let query = {
        created_by: {
          $ne: "Reception"
        }
      };

      if (fromDate || toDate) {

        query.createdAt = {};

        if (fromDate) {
          const from =
            new Date(fromDate);

          from.setHours(
            0,
            0,
            0,
            0
          );

          query.createdAt.$gte =
            from;
        }

        if (toDate) {
          const to =
            new Date(toDate);

          to.setHours(
            23,
            59,
            59,
            999
          );

          query.createdAt.$lte =
            to;
        }

      }

      if (project) {

        query.project = {
          $regex: project,
          $options: "i"
        };

      }

      if (executive) {

        query.assigned_to =
          executive
            .toLowerCase()
            .trim();

      }

      if (status) {

        query.status = status;

      }

      if (campaign) {

        query.$or = [
          {
            campaign_id:
              campaign
          },
          {
            meta_campaign_id:
              campaign
          },
          {
            campaign_name: {
              $regex:
                campaign,
              $options:
                "i"
            }
          },
          {
            meta_campaign_name: {
              $regex:
                campaign,
              $options:
                "i"
            }
          }
        ];

      }

      const leads =
        await Lead.find(query)
          .sort({
            createdAt: -1
          })
          .lean();

      const exportData =
        leads.map(lead => ({

          Name:
            lead.customer_name ||
            lead.name ||
            "",

          Phone:
            lead.phone || "",

          Email:
            lead.email || "",

          Source:
            lead.source || "",

          Project:
            lead.project || "",

          Campaign:
            lead.meta_campaign_name ||
            lead.campaign_name ||
            "",

          Campaign_ID:
            lead.meta_campaign_id ||
            lead.campaign_id ||
            "",

          Executive:
            lead.assigned_to || "",

          Status:
            lead.status || "",

          Created_At:
            lead.createdAt
              ? new Date(
                  lead.createdAt
                ).toLocaleString(
                  "en-IN"
                )
              : "",

          Ad_Name:
            lead.ad_name || ""

        }));


      // XLSX package already available in CRM
      const XLSX =
        require("xlsx");

      const workbook =
        XLSX.utils.book_new();

      const worksheet =
        XLSX.utils.json_to_sheet(
          exportData
        );

      XLSX.utils.book_append_sheet(
        workbook,
        worksheet,
        "Campaign Report"
      );

      const buffer =
        XLSX.write(
          workbook,
          {
            type: "buffer",
            bookType: "xlsx"
          }
        );

      res.setHeader(
        "Content-Disposition",
        "attachment; filename=campaign-report.xlsx"
      );

      res.setHeader(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      );

      res.send(buffer);

    } catch (error) {

      console.error(
        "CAMPAIGN REPORT EXPORT ERROR:",
        error
      );

      res.status(500).json({
        message:
          "Error exporting campaign report"
      });

    }

  }
);

/* =========================================
   PROJECTS REPORT (DATE WISE)
========================================= */

app.post("/api/projects-report", async (req, res) => {

  try {

  const { filters = {} } = req.body;

  const { from, to } = filters;

    let match = {};

    if (from || to) {

      match.createdAt = {};

      if (from) {
        match.createdAt.$gte = new Date(from);
      }

      if (to) {

        const end = new Date(to);
        end.setHours(23, 59, 59, 999);

        match.createdAt.$lte = end;

      }

    }

    const assignedData = await Lead.aggregate([
  {
    $match: match   // selected date / period
  },
  {
    $group: {
      _id: "$assigned_to",
      assigned: { $sum: 1 }
    }
  }
]);

const totalData = await Lead.aggregate([
  {
    $group: {
      _id: "$assigned_to",

      total: { $sum: 1 },

      interested: {
        $sum: {
          $cond: [
            { $eq: ["$status", "Interested"] },
            1,
            0
          ]
        }
      },

      booked: {
        $sum: {
          $cond: [
            { $eq: ["$status", "Booked"] },
            1,
            0
          ]
        }
      },

      pending: {
        $sum: {
          $cond: [
            {
              $in: [
                "$status",
                ["New", "Followup"]
              ]
            },
            1,
            0
          ]
        }
      }

    }
  }
]);



    const users = await User.find({}, {
  email: 1,
  name: 1
});

const data = totalData.map((item) => {

  const assignedRow = assignedData.find(
    (a) => a._id === item._id
  );

  const user = users.find(
    (u) => u.email === item._id
  );

  return {

    name: user?.name || item._id,

    assigned: assignedRow
      ? assignedRow.assigned
      : 0,

    total: item.total,

    interested: item.interested,

    booked: item.booked,

    pending: item.pending

  };

});

data.sort((a, b) => b.total - a.total);

data.sort((a, b) => b.total - a.total);

res.json(data);

} catch (err) {

  console.log(err);

  res.status(500).json([]);

}

});

/* =========================================
   TEAM PERFORMANCE REPORT
========================================= */

app.post("/api/team-performance", async (req, res) => {

  try {

    const { filters = {} } = req.body;

let assignedMatch = {};
let completedMatch = {};
let activityMatch = {};


    /* ============================
   DATE FILTER
    ============================ */
let start;
let end;


if (filters.reportType === "daily" && filters.date) {

    start = new Date(filters.date);
    start.setHours(0,0,0,0);

    end = new Date(filters.date);
    end.setHours(23,59,59,999);

}

else if (filters.reportType === "last7") {

    end = new Date();
    end.setHours(23,59,59,999);

    start = new Date();
    start.setDate(start.getDate()-6);
    start.setHours(0,0,0,0);

}

else if (filters.reportType === "monthly" && filters.month) {

    const [year,month] = filters.month.split("-");

    start = new Date(year,month-1,1);

    end = new Date(year,month,0);

    end.setHours(23,59,59,999);

}

else if (filters.reportType === "custom") {

    start = new Date(filters.from);
    start.setHours(0,0,0,0);

    end = new Date(filters.to);
    end.setHours(23,59,59,999);

}

if(start && end){

    assignedMatch.createdAt = {
        $gte:start,
        $lte:end
    };

    completedMatch.last_activity_date = {
        $gte:start,
        $lte:end
    };

    activityMatch.last_activity_date = {
    $gte:start,
    $lte:end
};

activityMatch.last_activity_by = {
    $exists: true,
    $ne: ""
};

}
    /* ===================================
       ASSIGNED TODAY
    =================================== */

    const assignedData =
      await Lead.aggregate([

        {
          $match: assignedMatch
        },

        {
          $group: {

            _id: "$assigned_to",

            assigned: {
              $sum: 1
            }

          }

        }

      ]);

       const completedData =
   await Lead.aggregate([

  {
    $match: completedMatch
  },

  {
    $group: {

      _id: "$last_activity_by",

      completed: {
        $sum: 1
      }

    }

  }

]);

    /* ===================================
       TOTAL PERFORMANCE
    =================================== */

    const performance = await Lead.aggregate([
  {
    $match: activityMatch
  },
  {
    $group: {
      _id: "$last_activity_by",

      total: { $sum: 1 },

      interested: {
        $sum: {
          $cond: [{ $eq: ["$status", "Interested"] }, 1, 0]
        }
      },

      followup: {
        $sum: {
          $cond: [{ $eq: ["$status", "Followup"] }, 1, 0]
        }
      },

      booked: {
        $sum: {
          $cond: [{ $eq: ["$status", "Booked"] }, 1, 0]
        }
      },

      notInterested: {
        $sum: {
          $cond: [{ $eq: ["$status", "Not Interested"] }, 1, 0]
        }
      },

      ringing: {
        $sum: {
          $cond: [{ $eq: ["$status", "Ringing"] }, 1, 0]
        }
      },

      callBack: {
        $sum: {
          $cond: [{ $eq: ["$status", "Call Back"] }, 1, 0]
        }
      },

      callCut: {
        $sum: {
          $cond: [{ $eq: ["$status", "Call Cut"] }, 1, 0]
        }
      },

      busy: {
        $sum: {
          $cond: [{ $eq: ["$status", "Busy"] }, 1, 0]
        }
      },

      switchOff: {
        $sum: {
          $cond: [{ $eq: ["$status", "Switch Off"] }, 1, 0]
        }
      },

      visitDone: {
  $sum: {
    $cond: [
      { $eq: ["$status", "Site Visit Done"] },
      1,
      0
    ]
  }
}}}
]);

const pendingData = await Lead.aggregate([
  {
    $match: assignedMatch
  },
  {
    $group: {
      _id: "$assigned_to",
      pending: {
        $sum: {
          $cond: [{ $eq: ["$status", "New"] }, 1, 0]
        }
      },
      newLead: {
        $sum: {
          $cond: [{ $eq: ["$status", "New"] }, 1, 0]
        }
      }
    }
  }
]);
     
    /* ===================================
       USER NAMES
    =================================== */

    const users =
      await User.find(
        { role: /executive/i },
        {
          name:1,
          email:1
        }
       );

       const finalData =
       users.map((user)=>{


        const perf =
          performance.find(
            p=>p._id===user.email
          );

         const assign =
          assignedData.find(
            a=>a._id===user.email
          );

          const completed =
          completedData.find(
          c => c._id === user.email
           );

           const pending =
pendingData.find(
  p => p._id === user.email
);
          
        return{

          name:user.name,

          email:user.email,

          assigned:
            assign?.assigned || 0,

          total:
            perf?.total || 0,

          newLead:
            perf?.newLead || 0,

          interested:
            perf?.interested || 0,

          followup:
            perf?.followup || 0,

          booked:
            perf?.booked || 0,

          notInterested:
            perf?.notInterested || 0,

          ringing:
            perf?.ringing || 0,

          callBack:
            perf?.callBack || 0,

          callCut:
            perf?.callCut || 0,

          busy:
            perf?.busy || 0,

          switchOff:
            perf?.switchOff || 0,

          visitDone:
            perf?.visitDone || 0,

          pending:
          pending?.pending || 0,

            completed:
           completed ? completed.completed : 0,

        };

      });

    res.json(finalData);

  }

  catch(err){

    console.log(err);

    res.status(500).json({
      message:"Server Error"
    });

  }

});

 app.post("/api/team-performance-details", async (req, res) => {
  try {

    const {
      executive,
      type,
      filters = {}
    } = req.body;

    let query = {
      assigned_to: executive
    };


  let start;
let end;

if (filters.reportType === "daily") {

  start = new Date(filters.date);
  start.setHours(0, 0, 0, 0);

  end = new Date(filters.date);
  end.setHours(23, 59, 59, 999);

}

else if (filters.reportType === "last7") {

  end = new Date();
  end.setHours(23,59,59,999);

  start = new Date();
  start.setDate(start.getDate()-6);
  start.setHours(0,0,0,0);

}

else if (filters.reportType === "monthly") {

  const [year,month] = filters.month.split("-");

  start = new Date(year,month-1,1);

  end = new Date(year,month,0);

  end.setHours(23,59,59,999);

}

else if (filters.reportType === "custom") {

  start = new Date(filters.from);
  start.setHours(0,0,0,0);

  end = new Date(filters.to);
  end.setHours(23,59,59,999);

}

if(type === "assigned"){

  query.createdAt = {
    $gte: start,
    $lte: end
  };

}

else if(type === "pending"){

  query.status = "New";

}

else{

  query.last_activity_date = {
    $gte: start,
    $lte: end
  };

  query.last_activity_by = executive;

}



    switch(type){

      case "interested":
        query.status="Interested";
        break;

      case "followup":
        query.status="Followup";
        break;

      case "booked":
        query.status="Booked";
        break;

      case "notInterested":
        query.status="Not Interested";
        break;

      case "ringing":
        query.status="Ringing";
        break;

      case "callBack":
        query.status="Call Back";
        break;

      case "callCut":
        query.status="Call Cut";
        break;

      case "busy":
        query.status="Busy";
        break;

      case "switchOff":
        query.status="Switch Off";
        break;

      case "visitDone":
       query.status = "Site Visit Done";
        break;
     
      default:
        break;
    }

    const leads = await Lead.find(query).sort({
      createdAt:-1
    });

    res.json(leads);

  } catch(err){

    console.log(err);

    res.status(500).json({
      message:"Server Error"
    });

  }
});

/* =========================================
   ADD FOLLOWUP
========================================= */

app.post(
  "/api/add-followup/:id",

  async (req, res) => {

    try {

      const {

        note,
        status,
        next_call_date

      } = req.body;

      const followup = {

        note,

        status,

        next_call_date:

          next_call_date

            ? new Date(
              next_call_date
            )

            : null

      };

      const updated =
        await Lead.findByIdAndUpdate(

          req.params.id,

          {

            $push: {

              followups:
                followup

            },

          $set: {
       status,
       next_call_date: followup.next_call_date,
        remark: note
          }

          },

          {

            new: true

          }

        );

      res.json({

        message:
          "Followup saved ✅",

        lead: updated

      });

    }

    catch {

      res.status(500).json({
        message: "Followup error ❌"
      });

    }

  }

);
/* =========================================
   CREATE FOLLOWUP
========================================= */

app.post(
  "/api/create-followup",

  async (req, res) => {

    try {

      const {

        leadId,
        note,
        followup_date,
        executive

      } = req.body;

      /* FIND LEAD */

      const lead = await Lead.findById(
        leadId
      );

      if (!lead) {

        return res.status(404).json({
          message: "Lead not found ❌"
        });

      }

      /* CREATE FOLLOWUP */

      const followup =
        await Followup.create({

          leadId,

          clientName: lead.name,

          phone: lead.phone,

          project: lead.project,

          executive,

          note,

          followup_date,

          status: "Followup"

        });

      /* UPDATE LEAD */

      lead.status = "Followup";

      lead.followup_date =
        followup_date;

      lead.next_call_date =
        followup_date;
      lead.remark = note;
      lead.followups.push({

        note,
        status: "Followup",
        next_call_date:
          followup_date

      });

      await lead.save();

      res.json({

        success: true,

        message:
          "Followup created ✅",

        followup

      });

    }

    catch (err) {

      console.log(err);

      res.status(500).json({

        message:
          "Create followup failed ❌"

      });

    }

  }

);
/* =========================================
   GET BOOKING COUNT
========================================= */

app.get(
  "/api/booking-count",
  async (req, res) => {

    try {

      const count =
        await Booking.countDocuments();

      res.json({
        total: count
      });

    }

    catch (err) {

      console.log(err);

      res.status(500).json({
        message: "Failed"
      });

    }

  }
);

/* =========================================
   UPDATE LEAD
========================================= */

app.put("/api/update-lead/:id", async (req, res) => {

  try {

    const data = { ...req.body };

    // If Attending Officer selected
    if (data.assigned_to_email) {

      const officer = await User.findOne({
        email: data.assigned_to_email.toLowerCase().trim()
      });

      if (officer) {
        data.assignedTo = officer.name;          // Display Name
        data.assigned_to = officer.email;        // Email
        data.assigned_to_email = officer.email; 
        data.assignedDate = new Date(); // Email
        data.last_activity_by =
        req.body.executive_email;

        data.last_activity_date =
        new Date();
      }
    }


    const updated = await Lead.findByIdAndUpdate(
      req.params.id,
      data,
      { new: true }
    );

    if (!updated) {
      return res.status(404).json({
        message: "Lead not found ❌"
      });
    }

    res.json({
      message: "Lead updated ✅",
      lead: updated
    });

  } catch (err) {

    console.log(err);

    res.status(500).json({
      message: "Update failed ❌"
    });

  }

});

/* =========================================
   DELETE SINGLE LEAD
========================================= */

app.delete(
  "/api/delete-lead/:id",
  auth,
  adminOnly,
  async (req, res) => {

    try {

      console.log("=================================");
      console.log("DELETE SINGLE LEAD REQUEST");
      console.log("Lead ID =", req.params.id);
      console.log("Logged User =", req.user);
      console.log("=================================");

      const leadId = req.params.id;

      if (!mongoose.Types.ObjectId.isValid(leadId)) {

        return res.status(400).json({
          success: false,
          message: "Invalid Lead ID ❌"
        });

      }

      const deletedLead =
        await Lead.findByIdAndDelete(leadId);

      if (!deletedLead) {

        return res.status(404).json({
          success: false,
          message: "Lead not found ❌"
        });

      }

      console.log(
        "Lead Deleted Successfully =",
        deletedLead._id
      );

      return res.status(200).json({
        success: true,
        message: "Lead deleted successfully ✅"
      });

    } catch (err) {

      console.error(
        "DELETE SINGLE LEAD ERROR =",
        err
      );

      return res.status(500).json({
        success: false,
        message: "Delete failed ❌",
        error: err.message
      });

    }

  }
);


/* =========================================
   DELETE MULTIPLE LEADS
========================================= */

app.post(
  "/api/delete-multiple-leads",
  auth,
  adminOnly,
  async (req, res) => {

    try {

      console.log("=================================");
      console.log("BULK DELETE REQUEST");
      console.log("Logged User =", req.user);
      console.log("IDs =", req.body.ids);
      console.log("=================================");

      const { ids } = req.body;

      if (!Array.isArray(ids)) {

        return res.status(400).json({
          success: false,
          message: "IDs array required ❌"
        });

      }

      if (ids.length === 0) {

        return res.status(400).json({
          success: false,
          message: "No leads selected ❌"
        });

      }

      const validIds = ids.filter((id) =>
        mongoose.Types.ObjectId.isValid(id)
      );

      if (validIds.length === 0) {

        return res.status(400).json({
          success: false,
          message: "No valid Lead IDs found ❌"
        });

      }

      const result = await Lead.deleteMany({
        _id: {
          $in: validIds
        }
      });

      console.log(
        "Deleted Count =",
        result.deletedCount
      );

      return res.status(200).json({

        success: true,

        deletedCount: result.deletedCount,

        message:
          `${result.deletedCount} leads deleted successfully ✅`

      });

    } catch (err) {

      console.error(
        "BULK DELETE ERROR =",
        err
      );

      return res.status(500).json({
        success: false,
        message: "Bulk delete failed ❌",
        error: err.message
      });

    }

  }
);

/* =========================================
   GET LEAD BOOKINGS
========================================= */

app.get(
"/api/lead-bookings/:leadId",

async(req,res)=>{

try{

const bookings =
await Booking.find({

leadId:
req.params.leadId

})
.sort({
createdAt:-1
});

res.json(bookings);

}catch(err){

console.log(err);

res.status(500).json({
message:"Failed"
});

}

});


/* =========================================
   CREATE BOOKING
========================================= */

app.post(
"/api/create-booking",
async(req,res)=>{

try{

const booking =
await Booking.create({

leadId:
req.body.leadId,

clientName:
req.body.clientName,

phone:
req.body.phone,

project:
req.body.project,

unitNo:
req.body.unitNo,

bookingAmount:
req.body.bookingAmount,

executive:
req.body.executive,

attendingOfficer:
req.body.attendingOfficer

});

await Lead.findByIdAndUpdate(
req.body.leadId,
{
$inc:{
totalBookings:1
}
}
);

res.json({
success:true,
booking
});

}catch(err){

console.log(err);

res.status(500).json({
message:"Booking failed"
});

}

});
/* =========================================
   BOOKING HISTORY
========================================= */

app.get(
  "/api/bookings/:leadId",

  async (req, res) => {

    try {

      const bookings =
        await Booking.find({

          leadId:
            req.params.leadId

        }).sort({
          createdAt: -1
        });

      res.json(bookings);

    }

    catch (err) {

      console.log(err);

      res.status(500).json({
        message: "Error"
      });

    }

  }

);
/* =========================================
   GET LEAD BOOKINGS
========================================= */

app.get(
"/api/lead-bookings/:leadId",

async(req,res)=>{

try{

const bookings =
await Booking.find({

leadId:
req.params.leadId

})
.sort({
createdAt:-1
});

res.json(bookings);

}catch(err){

console.log(err);

res.status(500).json({
message:"Failed"
});

}

});

/* =========================================
   TODAY FOLLOWUPS
========================================= */

app.get(
  "/api/today-followups/:email",

  async (req, res) => {

    try {

      const today = new Date();

      today.setHours(
        0, 0, 0, 0
      );

      const tomorrow =
        new Date(today);

      tomorrow.setDate(
        tomorrow.getDate() + 1
      );

      const followups =
        await Followup.find({

          executive:
            req.params.email,

            followup_date: {

            $gte: today,

            $lt: tomorrow

          }

        }).sort({

          followup_date: 1

        });

      res.json(followups);

    }

    catch (err) {

      console.log(err);

      res.status(500).json({

        message:
          "Today followups error ❌"

      });

    }

  }

);

/* =========================================
   MY FOLLOWUPS
========================================= */

app.get("/api/my-followups", async (req, res) => {

  try {

    const email = req.query.email
      ?.toLowerCase()
      .trim();

    const leads = await Lead.find({

      assigned_to: email,

      next_call_date: {
        $ne: null
      }

    }).sort({

      next_call_date: 1

    });

    res.json(leads);

  }

  catch (err) {

    console.log(err);

    res.status(500).json({
      message: "Followups fetch failed ❌"
    });

  }

});

/* =========================================
   EXECUTIVE DASHBOARD
========================================= */

app.get(
  "/api/executive/dashboard/:id",

  async (req, res) => {

    try {

      /* USER FIND */

      const user =
        await User.findById(
          req.params.id
        );

      if (!user) {

        return res.status(404).json({
          message: "User not found ❌"
        });

      }

      const email =
        user.email
          ?.toLowerCase()
          .trim();

      /* TOTAL LEADS */

    const totalLeads =
  await Lead.countDocuments({

    $or: [
      {
        assigned_to: email
      },
      {
        assigned_to_email: email
      }
    ]

  });
      /* FOLLOWUPS */

      const followups =
await Lead.countDocuments({

  $or: [
    { assigned_to: email },
    { assigned_to_email: email }
  ],

  status: "Followup"

});

    /* BOOKING DONE */

const bookingDone = await Lead.countDocuments({
  $or: [
    { assigned_to: email },
    { assigned_to_email: email }
  ],
  status: "Booked"
});

      /* INTERESTED */

     const hotLeads =
await Lead.countDocuments({

  $or: [
    { assigned_to: email },
    { assigned_to_email: email }
  ],

  status: "Interested"

});

        
      /* TODAY FOLLOWUPS */

      const today = new Date();

      today.setHours(
        0,
        0,
        0,
        0
      );

      const tomorrow =
        new Date(today);

      tomorrow.setDate(
        tomorrow.getDate() + 1
      );

      const todayFollowups =
        await Lead.countDocuments({

          assigned_to: email,

          next_call_date: {

            $gte: today,

            $lt: tomorrow

          }

        });


      /* TODAY FOLLOWUPS LIST */

      const todayFollowupsList = await Lead.find({
  $or: [
    { assigned_to: email },
    { assigned_to_email: email }
  ],

  followup_date: {
    $gte: today,
    $lt: tomorrow
  }
})
.select("name phone project followup_date")
.sort({ followup_date: 1 })
.limit(10);

                /* TODAY SITE VISITS */

      const todaySiteVisits =
        await Visit.find({

          calling_by: {
            $in: [email]
          },

          visitDate: {

            $gte: today,

            $lt: tomorrow

          }

        })

          .sort({
            visitDate: 1
          })

          .limit(10)
          .select(
            "clientName mobile project visitDate"
          );

      /* PENDING CALLS */

      const pendingCalls =
await Lead.countDocuments({

  $or: [
    { assigned_to: email },
    { assigned_to_email: email }
  ],

  status: "New"

});

      /* RECENT LEADS */

     const recentLeads =
await Lead.find({

  $or: [
    { assigned_to: email },
    { assigned_to_email: email }
  ]

})
.sort({
  createdAt: -1
})
.limit(5);

          /* RECENT ACTIVITIES */

const recentActivities =
await Lead.find({

  $or: [
    { assigned_to: email },
    { assigned_to_email: email }
  ]

})
.sort({
  updatedAt: -1
})
.limit(10)
.select(
  "name status remark createdAt updatedAt"
);

      /* CALLS */

      const calls =
        followups + bookingDone;
      res.json({

        totalLeads,
        followups,
        calls,
        bookingDone,
        todayFollowups,
        hotLeads,
        pendingCalls,
        recentLeads,
        recentActivities,
        todayFollowupsList,
         todaySiteVisits
      });

    }

    catch (err) {

      console.log(err);

      res.status(500).json({

        message:
          "Executive dashboard error ❌"

      });

    }

  }

);

/* =========================================
   EXECUTIVE REPORT
========================================= */

app.get(
  "/api/executive/report/:id",

  async (req, res) => {

    try {

      /* FIND USER */

      const user =
        await User.findById(
          req.params.id
        );

      if (!user) {

        return res.status(404).json({
          message: "User not found ❌"
        });

      }

      const email =
        user.email
          ?.toLowerCase()
          .trim();

      /* TOTAL LEADS */

      const total =
        await Lead.countDocuments({

          assigned_to: email

        });

      

      /* SITE VISITS */

      const siteVisit =
        await Lead.countDocuments({

          assigned_to: email,

          visit_created: true

        });

      /* NOT INTERESTED */

      const notInterested =
        await Lead.countDocuments({

          assigned_to: email,

          status: "Not Interested"

        });


      /* BOOKED */

      const booked =
        await Lead.countDocuments({

          assigned_to: email,

          status: "Booked"

        });

      /* RECENT LEADS */

      const recentLeads =
        await Lead.find({

          assigned_to: email

        })

          .sort({
            createdAt: -1
          })

          .limit(10);

            /* RECENT ACTIVITIES */

const recentActivities =
  await Lead.find({

    assigned_to: email

  })

  .sort({
    updatedAt: -1
  })

  .limit(10)

  .select(
  "name status executive_remark updatedAt"
);
      /* RESPONSE */

      res.json({

        total,

        interested,

        siteVisit,

        notInterested,

        booked,

        recentLeads,
        recentActivities


      });

    }

    catch (err) {

      console.log(err);

      res.status(500).json({

        message:
          "Executive report error ❌"

      });

    }

  }

);

/* =========================================
   DASHBOARD
========================================= */

app.get("/api/dashboard", async (req, res) => {

  try {

    const email = req.query.email?.toLowerCase();
    const role = req.query.role?.toLowerCase();

    let match = {};

   if (role === "executive") {

  match = {
    assigned_to_email: email
  };

}

  if (role === "executive") {

  const user = await User.findOne({ email });

  match = {
    $or: [
      {
        executive_email: email
      },
      {
        assigned_to: email
      },
      {
        assigned_to_email: email
      },
      {
        closingExecutive: user?.name
      }
    ]
  };

}

    console.log("================================");
    console.log("EMAIL =>", email);
    console.log("ROLE =>", role);
    console.log("MATCH =>", match);
    console.log("================================");

    const total = await Lead.countDocuments(match);


    console.log("TOTAL LEADS =>", total);
    const newLeads = await Lead.countDocuments({
      ...match,
      status: "New"
    });

    const booked = await Lead.countDocuments({
  $and: [
    match,
    { status: "Booked" }
  ]
});

    const interested = await Lead.countDocuments({
  $and: [
    match,
    { status: "Interested" }
  ]
});


const pending = await Lead.countDocuments({
  $and: [
    match,
    {
      $or: [
        { status: "New" },
        { status: "" },
        { status: null }
      ]
    }
  ]
});


const visits = await Lead.countDocuments({
  $and: [
    match,
    {
      visit_created: true
    }
  ]
});

const siteVisit = await Lead.countDocuments({
  ...match,
  visit_created: true
});

/* =====================================
   SITE VISIT DONE - EXECUTIVE WISE
===================================== */

const siteVisitByExecutive = await Lead.aggregate([
  {
    $match: {
      ...match,
      visit_created: true
    }
  },

  {
    $group: {
      _id: "$assigned_to",
      count: {
        $sum: 1
      }
    }
  },

  {
    $sort: {
      count: -1
    }
  }
]);

const today = new Date();
today.setHours(0,0,0,0);

const tomorrow = new Date(today);
tomorrow.setDate(today.getDate() + 1);

const followups = await Lead.countDocuments({
  $and: [
    match,
    {
      followup_date: {
        $gte: today,
        $lt: tomorrow
      }
    }
  ]
});

   const notInterested = await Lead.countDocuments({
  $and: [
    match,
    { status: "Not Interested" }
  ]
});

    const status = await Lead.aggregate([
      { $match: match },

      {
        $group: {
          _id: "$status",
          count: { $sum: 1 }
        }
      }
    ]);

const projectStats = await Lead.aggregate([
  {
    $match: match
  },
  {
    $group: {
      _id: "$project"
      ,
      count: {
        $sum: 1
      }
    }
  },
  {
    $sort: {
      count: -1
    }
  }
]);

const todayFollowupsList = await Lead.find({
  ...match,
  followup_date: {
    $gte: today,
    $lt: tomorrow
  }
}).select("name phone project");

const todaySiteVisits = await Lead.find({
  ...match,
  visit_date: {
    $gte: today,
    $lt: tomorrow
  }
}).select("name phone project");


/* RECENT LEADS */

const recentLeads = await Lead.find(match)

  .sort({
    createdAt: -1
  })

  .limit(10)

  .select(
    "name phone status assigned_to createdAt"
  );

  res.json({

  total,
  siteVisit,
  new: newLeads,
  booked,
  interested,
  not_interested: notInterested,
  status,
  recentLeads,
  pending,
  visits,
  followups,

  projectStats: projectStats.map(
    (p) => ({
      project: p._id,
      count: p.count
    })
  ),

  todayFollowupsList: todayFollowupsList,
  todaySiteVisits: todaySiteVisits
});

  }

catch (err) {

  console.log("DASHBOARD ERROR ❌");
  console.log(err);

  res.status(500).json({
    message: err.message
  });

}
});

/* =========================================
   CREATE PROJECT
========================================= */

app.post("/api/projects", auth, adminOnly, async (req, res) => {
  try {
    const {
      name,
      city,
      address,
      projectId,
      description,
      active
    } = req.body;

    /* VALIDATION */
    if (!name || !projectId) {
      return res.status(400).json({
        message: "Name & Project ID required ❌"
      });
    }

    const cleanProjectId = projectId.trim().toLowerCase();

    /* CHECK EXIST */
    const exists = await Project.findOne({
      projectId: cleanProjectId
    });

    if (exists) {
      return res.status(400).json({
        message: "Project already exists ❌"
      });
    }

    /* CREATE */
    const project = await Project.create({
      name,
      city,
      address,
      projectId: cleanProjectId,
      description,
      active
    });

    res.json({
      success: true,
      message: "Project created ✅",
      data: project
    });

  } catch (err) {
    console.log(err);
    res.status(500).json({
      message: "Create project failed ❌"
    });
  }
});


/* =========================================
   GET PROJECTS
========================================= */

app.get("/api/projects", async (req, res) => {
  try {
    const projects = await Project.find()
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      data: projects
    });

  } catch (err) {
    res.status(500).json({
      message: "Fetch projects failed ❌"
    });
  }
});


/* =========================================
   UPDATE PROJECT
========================================= */

app.put("/api/projects/:id", auth, adminOnly, async (req, res) => {
  try {

    const updated = await Project.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true }
    );

    if (!updated) {
      return res.status(404).json({
        message: "Project not found ❌"
      });
    }

    res.json({
      success: true,
      message: "Project updated ✅",
      data: updated
    });

  } catch (err) {
    res.status(500).json({
      message: "Update failed ❌"
    });
  }
});


/* =========================================
   DELETE PROJECT
========================================= */

app.delete("/api/projects/:id", auth, adminOnly, async (req, res) => {
  try {

    const deleted = await Project.findByIdAndDelete(
      req.params.id
    );

    if (!deleted) {
      return res.status(404).json({
        message: "Project not found ❌"
      });
    }

    res.json({
      success: true,
      message: "Project deleted ✅"
    });

  } catch (err) {
    res.status(500).json({
      message: "Delete failed ❌"
    });
  }
});


 /* =========================================
                      GET FOLLOWUPS
     ========================================= */

app.get("/api/followups/:id", async (req, res) => {

  try {

    const user = await User.findById(
      req.params.id
    );

    if (!user) {

      return res.status(404).json({
        message: "User not found ❌"
      });

    }

    const email = user.email
      ?.toLowerCase()
      .trim();

    const followups = await Lead.find({

      assigned_to: email,

      status: "Followup"

    }).sort({

      followup_date: 1

    });

    res.json(followups);

  }

  catch (err) {

    console.log(err);

    res.status(500).json({
      message: "Followups fetch failed ❌"
    });

  }

});

/* =========================================
   FULL DASHBOARD API
========================================= */

app.get("/api/dashboard-full", async (req, res) => {

  try {

    const email =
      req.query.email
        ?.toLowerCase()
        .trim();

    const role =
      req.query.role
        ?.toLowerCase()
        .trim();

        
    let match = {};

    /* ROLE FILTER */

    if (role === "executive") {

      match.assigned_to = email;

    }

    if (role === "manager") {

      match.assigned_manager = email;

    }
    

    /* =====================================
       SUMMARY COUNTS
    ===================================== */

    const total =
      await Lead.countDocuments(match);

    /* TODAY NEW LEADS */

    const today = new Date();

    today.setHours(0, 0, 0, 0);

    const tomorrow = new Date(today);

    tomorrow.setDate(
      tomorrow.getDate() + 1
    );

    const receptionEntries = await Visit.countDocuments({
  createdAt: {
    $gte: today,
    $lt: tomorrow
  }
});

    const newLeads =
  await Lead.countDocuments({

    ...match,

    status: {
      $regex: /^new$/i
    }
  });
   
    const booked =
      await Lead.countDocuments({

        ...match,

        status: "Booked"

      });

      const interested =
     await Lead.countDocuments({

    ...match,

    status: "Interested"

    });

    const notInterested =
      await Lead.countDocuments({

        ...match,

        status: "Not Interested"

      });

    const pending =
      await Lead.countDocuments({

        ...match,

        status: {
          $in: ["New", "Followup"]
        }

      });

      const newCount =
  await Lead.countDocuments({
    status: { $regex: /^new$/i }
  });
  
    /* =====================================
       STATUS CHART
    ===================================== */

    const statusData =
      await Lead.aggregate([

        {
          $match: match
        },

        {
          $group: {

            _id: "$status",

            count: {
              $sum: 1
            }

          }

        }

      ]);

    /* =====================================
       WEEKLY CHART
    ===================================== */

    const weekly =
      await Lead.aggregate([

        {
          $match: match
        },

        {
          $group: {

            _id: {
              $dayOfWeek: "$createdAt"
            },

            count: {
              $sum: 1
            }

          }

        },

        {
          $sort: {
            _id: 1
          }
        }
  
      ]);

    const dayMap = {
      1: "Sun",
      2: "Mon",
      3: "Tue",
      4: "Wed",
      5: "Thu",
      6: "Fri",
      7: "Sat"
    };

    const weeklyData =
      weekly.map((w) => ({

        day: dayMap[w._id],

        count: w.count

      }));

    /* =====================================
       EXECUTIVE PERFORMANCE
    ===================================== */

    const executives =
      await Lead.aggregate([

        {
          $match: match
        },

        {
          $group: {

            _id: "$assigned_to",

            total: {
              $sum: 1
            },

            interested: {
              $sum: {
                $cond: [
                  {
                    $eq: ["$status", "Interested"]
                  },
                  1,
                  0
                ]
              }
            },

            booked: {
              $sum: {
                $cond: [
                  {
                    $eq: ["$status", "Booked"]
                  },
                  1,
                  0
                ]
              }
            },

            pending: {
              $sum: {
                $cond: [
                  {
                    $in: [
                      "$status",
                      ["New", "Followup"]
                    ]
                  },                 
                  1,
                  0
                ]
              }
            },

        


            todayAssigned: {
  $sum: {
    $cond: [
      {
        $and: [
          {
            $gte: [
              "$createdAt",
              today
            ]
          },
          {
            $lt: [
              "$createdAt",
              tomorrow
            ]
          }
        ]
      },
      1,
      0
    ]
  }
}

          }

        },

       {
  $project: {

    name: "$_id",

    total: 1,

    interested: 1,

    booked: 1,

    pending: 1,

   

    todayAssigned: 1
  }
}

      ]);

  /* =====================================
   SITE VISITS BY EXECUTIVE
===================================== */

const siteVisitData =
  await Visit.aggregate([

    {
      $match: {

        $or: [

          {
            assigned_to: {
              $ne: null
            }
          },

          {
            calling_by: {
              $exists: true,
              $ne: []
            }
          }

        ]

      }

    },

    {
      $group: {

        _id: {
          $ifNull: [
            "$assigned_to",
            {
              $arrayElemAt: [
                "$calling_by",
                0
              ]
            }
          ]
        },

        count: {
          $sum: 1
        }

      }

    }

  ]);


const siteVisitMap = {};

siteVisitData.forEach((v) => {

  if (v._id) {

    siteVisitMap[
      String(v._id)
        .toLowerCase()
        .trim()
    ] = v.count;

  }

});


const executivesData =
  executives.map((e) => {

    const executiveName =
      String(e.name || "")
        .toLowerCase()
        .trim();

    return {

      name: e.name || "",

      total: e.total || 0,

      interested: e.interested || 0,

      booked: e.booked || 0,

      pending: e.pending || 0,

      todayAssigned:
        e.todayAssigned || 0,

      siteVisits:
        siteVisitMap[executiveName] || 0

    };

  });

    
    /* =====================================
       LEAD ASSIGNMENT
    ===================================== */

    const assignments =
      await Lead.aggregate([

        {
          $match: match
        },

        {
          $group: {

            _id: "$assigned_to",

            count: {
              $sum: 1
            }

          }

        }

      ]);

    const assignmentData =
      assignments.map((a) => ({

        name: a._id || "Unassigned",

        count: a.count

      }));

    /* =====================================
       TEAM LEADERBOARD
    ===================================== */

    const leaderboard =
      [...assignmentData]

        .sort((a, b) =>
          b.count - a.count
        )

        .slice(0, 5);
/* =====================================
   EXECUTIVE BOOKING PERFORMANCE
   BOOKED LEADS BY EXECUTIVE
===================================== */

const bookingPerformance =
  await Lead.aggregate([

    /* ===============================
       ONLY BOOKED LEADS
    =============================== */

    {
      $match: {

        ...match,

        status: {
          $regex: /^booked$/i
        }

      }
    },

    /* ===============================
       FIND EXECUTIVE
    =============================== */

    {
      $project: {

        executive: {

          $cond: [

            {
              $and: [
                {
                  $ne: [
                    "$assigned_to",
                    null
                  ]
                },
                {
                  $ne: [
                    "$assigned_to",
                    ""
                  ]
                }
              ]
            },

            "$assigned_to",

            {
              $cond: [

                {
                  $and: [
                    {
                      $ne: [
                        "$assigned_to_email",
                        null
                      ]
                    },
                    {
                      $ne: [
                        "$assigned_to_email",
                        ""
                      ]
                    }
                  ]
                },

                "$assigned_to_email",

                {
                  $cond: [

                    {
                      $and: [
                        {
                          $ne: [
                            "$executive_email",
                            null
                          ]
                        },
                        {
                          $ne: [
                            "$executive_email",
                            ""
                          ]
                        }
                      ]
                    },

                    "$executive_email",

                    "Unassigned"

                  ]

                }

              ]

            }

          ]

        }

      }

    },

    /* ===============================
       GROUP BY EXECUTIVE
    =============================== */

    {
      $group: {

        _id: "$executive",

        count: {
          $sum: 1
        }

      }

    },

    /* ===============================
       SORT HIGHEST BOOKINGS FIRST
    =============================== */

    {
      $sort: {
        count: -1
      }

    }

  ]);


/* ===============================
   FINAL BOOKING DATA
=============================== */

const bookingPerformanceData =
  bookingPerformance.map((b) => ({

    name:
      b._id || "Unassigned",

    count:
      b.count

  }));
  
  /* =====================================
       TODAY FOLLOWUPS
    ===================================== */

    const followups =
      await Lead.find({

        ...match,

        next_call_date: {

          $gte: today,

          $lt: tomorrow

        }

      })

        .select("name phone")

        .limit(10);

       
    /* =====================================
       MISSED FOLLOWUPS
    ===================================== */

    const missedFollowups =
      await Lead.find({

        ...match,

        next_call_date: {
          $lt: today
        },

        status: {
          $ne: "Booked"
        }

      })

        .select("name phone")

        .limit(10);

    /* =====================================
       PROJECT ANALYSIS
    ===================================== */

    const projects =
      await Lead.aggregate([

        {
          $match: match
        },

        {
          $group: {

            _id: "$project",

            count: {
              $sum: 1
            }

          }

        }

      ]);

    /* =====================================
       SOURCE ANALYSIS
    ===================================== */

    const sources =
      await Lead.aggregate([

        {
          $match: match
        },

        {
          $group: {

            _id: "$source",

            count: {
              $sum: 1
            }

          }

        }

      ]);

    /* =====================================
       REVENUE CHART
    ===================================== */

    const revenue =
      await Lead.aggregate([

        {
          $match: {

            ...match,

            status: "Booked"

          }
        },

        {
          $group: {

            _id: {
              $month: "$createdAt"
            },

            amount: {
              $sum: 50000
            }

          }

        },

        {
          $sort: {
            _id: 1
          }
        }

      ]);

    const monthMap = {
      1: "Jan",
      2: "Feb",
      3: "Mar",
      4: "Apr",
      5: "May",
      6: "Jun",
      7: "Jul",
      8: "Aug",
      9: "Sep",
      10: "Oct",
      11: "Nov",
      12: "Dec"
    };

    const revenueData =
      revenue.map((r) => ({

        month: monthMap[r._id],

        amount: r.amount

      }));

    /* =====================================
       RECENT ACTIVITIES
    ===================================== */

    const activities =
      await Lead.find(match)

        .sort({
          updatedAt: -1
        })

        .limit(10);

    const activityData =
      activities.map((a) => ({

        user:
          a.assigned_to || "Admin",

        message:
          `${a.name} marked as ${a.status}`

      }));


    /* =====================================
       FINAL RESPONSE
    ===================================== */

    res.json({
      total,
      new: newLeads,
      interested,
      booked,
      not_interested: notInterested,
      receptionEntries,
      pending,
      statusData,
      executives: executivesData,
      assignments: assignmentData,
      leaderboard,
      bookingPerformance:
      bookingPerformanceData,
      followups,
      missedFollowups,
      projects,
      sources,
      revenue: revenueData,
      activities: activityData,
      weekly: weeklyData
    });
  }

  catch (err) {

    console.log(err);

    res.status(500).json({

      message:
        "Dashboard API Error ❌"

    });

  }

});

/* =========================================
   GLOBAL ERROR HANDLER
========================================= */

app.use((err, req, res, next) => {

  console.log("GLOBAL ERROR ❌", err);

  res.status(err.status || 500).json({
    success: false,
    message: err.message || "Server Error ❌"
  });

});
/* =========================================
   START SERVER
========================================= */


process.on("unhandledRejection", (err) => {
  console.log("UNHANDLED REJECTION ❌", err);
});

process.on("uncaughtException", (err) => {
  console.log("UNCAUGHT EXCEPTION ❌", err);
});

const PORT = process.env.PORT || 5000;

/* =========================================
   99ACRES WEBHOOK
========================================= */

app.post("/api/99acres-webhook", async (req, res) => {

  try {

    console.log("99acres Lead =>", req.body);

    const data = req.body;

    /* =========================
       NORMALIZE PHONE
    ========================= */

    const phone = normalizePhone(
      data.phone || data.mobile || ""
    );

    /* =========================
       DUPLICATE CHECK
    ========================= */

    const exists = await Lead.findOne({
      phone
    });

    if (exists) {

      return res.json({
        success: true,
        message: "Duplicate skipped"
      });

    }

/* =========================================
   AUTO ASSIGN EXECUTIVE
========================================= */

const assignment =
  await autoAssignLead();


/* =========================================
   CREATE 99ACRES LEAD
========================================= */

const lead = await Lead.create({

  name:
    data.name ||
    data.customer_name ||
    "",

  phone,

  email:
    data.email ||
    "",

  source:
    "99acres",

  subSource:
    "99acres",

  project:
    data.project ||
    data.project_name ||
    "",

  status:
    "New",

  /* =====================================
     AUTOMATIC EXECUTIVE ASSIGNMENT
  ===================================== */

  assigned_to:
    assignment.assigned_to,

  assigned_to_email:
    assignment.assigned_to_email,

  assignedDate:
    assignment.assigned_to
      ? new Date()
      : null,

  created_by:
    "99acres"

});

   res.json({

  success: true,

  message:
    "Lead Added & Assigned Successfully ✅",

  assigned_to:
    lead.assigned_to,

  assigned_to_email:
    lead.assigned_to_email,

  lead

});

  }

  catch (err) {

    console.log(err);

    res.status(500).json({
      message: "Webhook failed ❌"
    });

  }

});


app.get("/", (req, res) => {
  res.send("CRM Backend Running ✅");
});


// ==========================================
// META WEBHOOK VERIFICATION
// ==========================================

const META_VERIFY_TOKEN = process.env.META_VERIFY_TOKEN;

app.get("/api/meta-webhook", (req, res) => {
  const mode = req.query["hub.mode"];
  const token = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];

  console.log("META WEBHOOK VERIFY:", {
    mode,
    tokenReceived: !!token,
    challengeReceived: !!challenge,
    verifyTokenConfigured: !!META_VERIFY_TOKEN,
  });


  if (
    mode === "subscribe" &&
    META_VERIFY_TOKEN &&
    token === META_VERIFY_TOKEN &&
    challenge
  ) {
    console.log("META WEBHOOK VERIFIED ✅");

    return res
      .status(200)
      .type("text/plain")
      .send(String(challenge));
  }

  console.log("META WEBHOOK VERIFICATION FAILED ❌");

  return res.sendStatus(403);
});

// ==========================================
// GET PAGE-SPECIFIC META ACCESS TOKEN
// ==========================================
function getMetaPageAccessToken(pageId) {
  const id = String(pageId || "").trim();

  const pageTokens = {
    "1344614122070935": process.env.META_PAGE_ACCESS_TOKEN_1344614122070935,
    "106962818689846": process.env.META_PAGE_ACCESS_TOKEN_106962818689846,
    "104674325032897": process.env.META_PAGE_ACCESS_TOKEN_104674325032897
  };

  const token = pageTokens[id];

  if (!token || !String(token).trim()) {
    console.error("META PAGE TOKEN MISSING ❌ Page ID:", id);
    return "";
  }

  return String(token).trim();
}

// ==========================================
// GET FACEBOOK PAGE NAME
// ==========================================
async function getMetaPageName(pageId, accessToken) {
  try {
    const response = await axios.get(
      `https://graph.facebook.com/v26.0/${pageId}`,
      {
        params: {
          fields: "name",
          access_token: accessToken
        },
        timeout: 15000
      }
    );

    return response.data?.name || "";
  } catch (error) {
    console.error(
      "META PAGE NAME ERROR:",
      error?.response?.data || error.message
    );
    return "";
  }
}


// ==========================================
// META AD + CAMPAIGN DETAILS
// ==========================================

async function getMetaCampaignDetails(adId, pageId) {
  try {
    const cleanAdId = String(adId || "").trim();
    const cleanPageId = String(pageId || "").trim();

    // ==========================================
    // AD ID CHECK
    // ==========================================

    if (!cleanAdId) {
      console.log(
        "META CAMPAIGN LOOKUP SKIPPED: ad_id missing ❌"
      );

      return {
        success: false,
        ad_id: "",
        ad_name: "",
        campaign_id: "",
        campaign_name: "",
        lookup_status: "missing_ad_id"
      };
    }

    // ==========================================
    // SELECT ADS TOKEN BY PAGE
    // ==========================================

    let adsAccessToken = "";

    if (
      cleanPageId === "1344614122070935"
    ) {
      // Affordable Life
      adsAccessToken =
        process.env.META_ADS_ACCESS_TOKEN_AFFORDABLE;

    } else if (
      cleanPageId === "104674325032897"
    ) {
      // Zaminwale.com
      adsAccessToken =
        process.env.META_ADS_ACCESS_TOKEN_ZAMINWALE;

    } else if (
      cleanPageId === "106962818689846"
    ) {
      // Zaminwale Pvt Ltd
      adsAccessToken =
        process.env.META_ADS_ACCESS_TOKEN_ZAMINWALE;

    } else {
      console.error(
        "META ADS TOKEN: UNKNOWN PAGE ID ❌",
        cleanPageId
      );

      return {
        success: false,
        ad_id: cleanAdId,
        ad_name: "",
        campaign_id: "",
        campaign_name: "",
        lookup_status: "unknown_page_id"
      };
    }

    // ==========================================
    // TOKEN CHECK
    // ==========================================

    if (
      !adsAccessToken ||
      !String(adsAccessToken).trim()
    ) {
      console.error(
        "META ADS ACCESS TOKEN MISSING ❌ Page:",
        cleanPageId
      );

      return {
        success: false,
        ad_id: cleanAdId,
        ad_name: "",
        campaign_id: "",
        campaign_name: "",
        lookup_status: "missing_ads_access_token"
      };
    }

    // ==========================================
    // LOG TOKEN SOURCE
    // ==========================================

    console.log(
      "META AD LOOKUP START:",
      cleanAdId
    );

    console.log(
      "META PAGE ID:",
      cleanPageId
    );

    console.log(
      "META ADS TOKEN SOURCE:",
      cleanPageId === "1344614122070935"
        ? "META_ADS_ACCESS_TOKEN_AFFORDABLE"
        : "META_ADS_ACCESS_TOKEN_ZAMINWALE"
    );

    // ==========================================
    // GET AD + CAMPAIGN DETAILS
    // ==========================================

    const response = await axios.get(
      `https://graph.facebook.com/v26.0/${cleanAdId}`,
      {
        params: {
          fields:
             "id,name,adset{id,name},campaign{id,name}",
          access_token:
            String(adsAccessToken).trim()
        },

        timeout: 15000
      }
    );

    const ad =
      response.data || {};

      const adName =
       String(
    ad.name || ""
  ).trim();


const adset =
  ad.adset || {};


const adsetId =
  String(
    adset.id || ""
  ).trim();

const adsetName =
  String(
    adset.name || ""
  ).trim();

console.log(
  "META ADSET ID:",
  adsetId || "EMPTY"
);

console.log(
  "META ADSET NAME:",
  adsetName || "EMPTY"
);
    const campaign =
      ad.campaign || {};

    const campaignId =
      String(
        campaign.id || ""
      ).trim();

    const campaignName =
      String(
        campaign.name || ""
      ).trim();

    // ==========================================
    // LOG RESULT
    // ==========================================

    console.log(
      "META AD NAME:",
      adName || "EMPTY"
    );

    console.log(
      "META CAMPAIGN ID:",
      campaignId || "EMPTY"
    );

    console.log(
      "META CAMPAIGN NAME:",
      campaignName || "EMPTY"
    );

    // ==========================================
    // RETURN SUCCESS
    // ==========================================

   return {
  success: true,
  ad_id: cleanAdId,
  ad_name: adName,
  adset_id: adsetId,
  adset_name: adsetName,
  campaign_id: campaignId,
  campaign_name: campaignName,
  lookup_status: "success"
};
  } catch (error) {

    console.error(
      "META CAMPAIGN LOOKUP ERROR ❌:",
      error?.response?.data ||
      error?.message ||
      error
    );

    // ==========================================
    // IMPORTANT:
    // CAMPAIGN ERROR MUST NOT BLOCK LEAD
    // ==========================================

    return {
      success: false,
      ad_id:
        String(adId || "").trim(),
      ad_name: "",
      campaign_id: "",
      campaign_name: "",
      lookup_status: "failed"
    };
  }
}


// ==========================================
// GET PROJECT DYNAMICALLY FROM META FIELD DATA
// ==========================================
function getMetaProject(fieldData) {
  try {
    const fields = Array.isArray(fieldData)
      ? fieldData
      : [];

    // First try known project field names
    const exactProject = getMetaField(fields, [
      "project",
      "project_name",
      "interested_project",
      "choose_your_project",
      "select_project",
      "which_project",
      "which_project_are_you_interested_in",
      "which_project_are_you_interested_in?",
     
    ]);

    if (exactProject) {
      return String(exactProject).trim();
    }

    // Dynamic project field detection
    for (const field of fields) {
      const fieldName = String(
        field?.name || ""
      )
        .trim()
        .toLowerCase();

      const values = Array.isArray(field?.values)
        ? field.values
        : [];

      const value = String(
        values?.[0] || ""
      ).trim();

      if (!fieldName || !value) {
        continue;
      }

      if (
        fieldName.includes("project") ||
        fieldName.includes("which_project") ||
        fieldName.includes("interested_project") ||
        fieldName.includes("select_project")
      ) {
        console.log(
          "META PROJECT FIELD FOUND:",
          {
            fieldName,
            value
          }
        );

        return value;
      }
    }

    console.log(
      "META PROJECT FIELD NOT FOUND ❌"
    );

    return "";

  } catch (error) {

    console.error(
      "META PROJECT EXTRACTION ERROR ❌:",
      error?.message || error
    );

    return "";
  }
}

// ==========================================
// META LEAD ADS WEBHOOK
// ==========================================

app.post("/api/meta-webhook", async (req, res) => {
  try {
    console.log(
      "=========================================="
    );

    console.log(
      "META WEBHOOK DATA =",
      JSON.stringify(req.body, null, 2)
    );

    // Meta ला लगेच 200 response
    res.sendStatus(200);

    const entries = req.body?.entry || [];

    for (const entry of entries) {
      const changes = entry?.changes || [];

      for (const change of changes) {
        if (change?.field !== "leadgen") {
          continue;
        }

        const value = change?.value || {};

        const leadgenId = value?.leadgen_id;
       const pageId = String(
         entry?.id || value?.page_id || ""
       ).trim();
        const formId = value?.form_id || "";
     let adId = String(value?.ad_id || "").trim();

    console.log("META WEBHOOK RAW AD ID:", adId || "EMPTY");
        console.log("META WEBHOOK AD DETAILS:", {
  pageId,
  leadgenId,
  adId,
  formId
});

        if (!leadgenId) {
          console.log(
            "META: leadgen_id missing ❌"
          );
          continue;
        }

        console.log(
          "META LEADGEN ID =",
          leadgenId
        );

    // ======================================
// GET LEAD DETAILS FROM META
// ======================================

const pageAccessToken = getMetaPageAccessToken(pageId);

if (!pageAccessToken) {
  console.error("META LEAD SKIPPED: Page token unavailable ❌");
  continue;
}

console.log("META PAGE TOKEN SELECTED FOR PAGE:", pageId);

// Graph API URL
const graphUrl = `https://graph.facebook.com/v26.0/${leadgenId}`;

const metaResponse = await axios.get(graphUrl, {
  params: {
    access_token: pageAccessToken
  },
  timeout: 15000
});

const metaLead = metaResponse.data || {};

// ======================================
// FETCH ADDITIONAL META AD DETAILS
// ======================================

let metaAdDetails = {};

try {
  const adDetailsResponse = await axios.get(graphUrl, {
    params: {
      fields:
        "ad_id,ad_name,adset_id,adset_name,campaign_id,campaign_name",
      access_token: pageAccessToken
    },
    timeout: 15000
  });

  metaAdDetails = adDetailsResponse.data || {};

  console.log("META DIRECT CAMPAIGN DETAILS:", {
    ad_id: metaAdDetails.ad_id || "",
    ad_name: metaAdDetails.ad_name || "",
    adset_name: metaAdDetails.adset_name || "",
    campaign_id: metaAdDetails.campaign_id || "",
    campaign_name: metaAdDetails.campaign_name || ""
  });

} catch (error) {
  console.error(
    "META DIRECT CAMPAIGN DETAILS ERROR:",
    error?.response?.data || error.message
  );
}

// ======================================
// GET AD ID FROM META LEAD DETAILS
// ======================================
if (!adId) {
  adId = String(
    metaLead?.ad_id ||
    metaAdDetails?.ad_id ||
    ""
  ).trim();
}

console.log("FINAL META AD ID:", adId || "EMPTY");

console.log("META LEAD AD DETAILS:", {
  ad_id: metaLead?.ad_id || "",
  form_id: metaLead?.form_id || "",
  leadgen_id: metaLead?.id || ""
});


// ======================================
// FETCH FACEBOOK PAGE & CAMPAIGN DETAILS
// ======================================

const metaPageName = await getMetaPageName(
  pageId,
  pageAccessToken
);

console.log("CAMPAIGN LOOKUP INPUT:", {
  pageId,
  adId,
  pageTokenAvailable: !!pageAccessToken,
  affordableAdsTokenAvailable: !!process.env.META_ADS_ACCESS_TOKEN_AFFORDABLE,
  zaminwaleAdsTokenAvailable: !!process.env.META_ADS_ACCESS_TOKEN_ZAMINWALE
});


// ======================================
// GET CAMPAIGN DETAILS FROM AD API
// ======================================

const adLookupDetails = await getMetaCampaignDetails(
  adId,
  pageId
);

// ======================================
// COMBINE DIRECT LEAD DETAILS + AD LOOKUP
// ======================================

const campaignDetails = {
  success: Boolean(
    metaAdDetails?.campaign_name ||
    adLookupDetails?.campaign_name
  ),

  ad_id:
    metaAdDetails?.ad_id ||
    adLookupDetails?.ad_id ||
    adId,

  ad_name:
    metaAdDetails?.ad_name ||
    adLookupDetails?.ad_name ||
    "",

  adset_id:
    metaAdDetails?.adset_id ||
    adLookupDetails?.adset_id ||
    "",

  adset_name:
    metaAdDetails?.adset_name ||
    adLookupDetails?.adset_name ||
    "",

  campaign_id:
    metaAdDetails?.campaign_id ||
    adLookupDetails?.campaign_id ||
    "",

  campaign_name:
    metaAdDetails?.campaign_name ||
    adLookupDetails?.campaign_name ||
    "",

  lookup_status:
    (
      metaAdDetails?.campaign_name ||
      adLookupDetails?.campaign_name
    )
      ? "success"
      : adLookupDetails?.lookup_status || "campaign_fields_unavailable"
};

console.log("FINAL CAMPAIGN DETAILS:", campaignDetails);

console.log("META CAMPAIGN LOOKUP DEBUG:", {
  leadgenId,
  pageId,
  adId,
  campaign_name: campaignDetails?.campaign_name,
  ad_name: campaignDetails?.ad_name,
  adset_name: campaignDetails?.adset_name,
  lookup_status: campaignDetails?.lookup_status
});
console.log("META PAGE NAME:", metaPageName);
console.log("META CAMPAIGN:", campaignDetails);
console.log(
  "META LEAD DETAILS =",
  JSON.stringify(metaLead, null, 2)
);

        // ======================================
        // EXTRACT FIELD DATA
        // ======================================

        const fieldData =
          metaLead?.field_data || [];

        const name = getMetaField(
          fieldData,
          [
            "full_name",
            "name",
            "your_name",
            "client_name"
          ]
        );

        const phoneRaw = getMetaField(
          fieldData,
          [
            "phone_number",
            "phone",
            "mobile",
            "mobile_number",
            "phone_no"
          ]
        );

        const email = getMetaField(
          fieldData,
          [
            "email",
            "email_address"
          ]
        );

        const city = getMetaField(
          fieldData,
          [
            "city",
            "location"
          ]
        );

       const project = getMetaProject(fieldData);

        // ======================================
        // NORMALIZE PHONE
        // ======================================

        const phone =
          normalizePhone(phoneRaw);


        if (!phone) {
          console.log(
            "META LEAD PHONE MISSING ❌",
            leadgenId
          );

          continue;
        }


    
     // ======================================
// PAGE-WISE LEAD ASSIGNMENT
// ======================================

// ======================================
// CAMPAIGN-WISE + PAGE-WISE ASSIGNMENT
// ======================================

const affordablePageId = "1344614122070935";
const shailaPageId = "104674325032897";

let assignment;

// ==========================================
// PEN CAMPAIGN - FIXED ASSIGNMENT
// HIGHEST PRIORITY
// ==========================================

// ==========================================
// CHECK PEN IN CAMPAIGN / AD / ADSET NAME
// ==========================================

const campaignNameForAssignment = String(
  campaignDetails?.campaign_name || ""
).trim();

const adNameForAssignment = String(
  campaignDetails?.ad_name || ""
).trim();

const adsetNameForAssignment = String(
  campaignDetails?.adset_name || ""
).trim();

const isPenCampaign = [
  campaignNameForAssignment,
  adNameForAssignment,
  adsetNameForAssignment
].some(name => /\bpen\b/i.test(name));


// ==========================================
// CHECK HIRING IN CAMPAIGN / AD / ADSET NAME
// ==========================================

const isHiringCampaign = [
  campaignNameForAssignment,
  adNameForAssignment,
  adsetNameForAssignment
].some(name => /hiring/i.test(name));

console.log("HIRING CAMPAIGN CHECK:", {
  campaign: campaignNameForAssignment,
  ad: adNameForAssignment,
  adset: adsetNameForAssignment,
  isHiringCampaign
});



console.log("PEN CAMPAIGN CHECK:", {
  campaign: campaignNameForAssignment,
  ad: adNameForAssignment,
  adset: adsetNameForAssignment,
  isPenCampaign
});
if (isPenCampaign) {

  const chaitanya = await User.findOne({
    email: "chaitanya@zaminwale.com"
  });

  if (!chaitanya) {

    console.error(
      "PEN CAMPAIGN USER NOT FOUND ❌"
    );

    continue;
  }

  assignment = {

    assigned_to_email: chaitanya.email,

    assigned_to:
      chaitanya.name ||
      chaitanya.userName ||
      chaitanya.username ||
      chaitanya.email

  };

  console.log(
    "PEN CAMPAIGN FIXED ASSIGNED ✅:",
    assignment.assigned_to_email
  );

}
 


// ==========================================
// HIRING CAMPAIGN
// ROUND ROBIN - SHRADDHA, HR
// ==========================================

else if (isHiringCampaign) {

  const executiveEmails = [
    "shraddha@zaminwale.com",
    "hiring@zaminwale.com"
  ];

  const executives = await User.find({
    email: {
      $in: executiveEmails
    }
  }).select("name userName username email");

  if (executives.length !== executiveEmails.length) {

    console.error(
      "HIRING ROUND ROBIN: BOTH USERS NOT FOUND ❌",
      executives.map(user => user.email)
    );

    continue;
  }

  // FIXED ORDER:
  // SHRADDHA → HR

  const orderedExecutives = executiveEmails
    .map((email) =>
      executives.find(
        (user) =>
          String(user.email || "").toLowerCase().trim() ===
          email.toLowerCase()
      )
    )
    .filter(Boolean);

  // FIND LAST HIRING ASSIGNED LEAD

  const lastLead = await Lead.findOne({

    source: "Facebook",

    assigned_to_email: {
      $in: executiveEmails
    },

    meta_campaign_name: {
      $regex: "Hiring",
      $options: "i"
    }

  }).sort({

    assignedDate: -1,
    createdAt: -1

  });

  let nextIndex = 0;

  if (lastLead?.assigned_to_email) {

    const lastEmail = String(
      lastLead.assigned_to_email
    ).toLowerCase().trim();

    const lastIndex = executiveEmails.findIndex(
      email =>
        email.toLowerCase() === lastEmail
    );

    if (lastIndex !== -1) {
      nextIndex = (lastIndex + 1) % executiveEmails.length;
    }
  }

  const nextExecutive = orderedExecutives[nextIndex];

  assignment = {

    assigned_to_email: nextExecutive.email,

    assigned_to:
      nextExecutive.name ||
      nextExecutive.userName ||
      nextExecutive.username ||
      nextExecutive.email

  };

  console.log("==========================================");
  console.log("HIRING ROUND ROBIN ASSIGNED:", assignment.assigned_to_email);
  console.log("LAST HIRING EXECUTIVE:", lastLead?.assigned_to_email || "NONE");
  console.log("NEXT HIRING EXECUTIVE:", assignment.assigned_to_email);
  console.log("==========================================");

}


// ==========================================
// AFFORDABLE LIFE PAGE
// ==========================================

else if (
  String(pageId || "").trim() === affordablePageId
) {

  const affordableExecutive = await User.findOne({
    email: "affordable@zaminwale.in"
  });

  if (!affordableExecutive) {

    console.error(
      "CRM USER NOT FOUND: affordable@zaminwale.in"
    );

    continue;
  }

  assignment = {

    assigned_to_email: affordableExecutive.email,

    assigned_to:
      affordableExecutive.name ||
      affordableExecutive.userName ||
      affordableExecutive.username ||
      affordableExecutive.email

  };

  console.log(
    "AFFORDABLE LIFE FIXED ASSIGNED:",
    assignment.assigned_to_email
  );

}


// ==========================================
// ZAMINWALE.COM PAGE
// ROUND ROBIN - SHAILA, JYOTI, VRUSHALI
// ==========================================

else if (
  String(pageId || "").trim() === shailaPageId
) {

  const executiveEmails = [
    "shaila@zaminwale.com",
    "jyoti@zaminwale.com",
    "vrushali@zaminwale.com"
  ];

  const executives = await User.find({
    email: {
      $in: executiveEmails
    }
  }).select("name userName username email");

  if (!executives.length) {

    console.error(
      "ZAMINWALE.COM ROUND ROBIN: NO EXECUTIVES FOUND ❌"
    );

    continue;
  }

  // FIXED ORDER:
  // Shaila → Jyoti → Vrushali

  const orderedExecutives = executiveEmails
    .map((email) =>
      executives.find(
        (user) =>
          String(user.email || "").toLowerCase() ===
          email.toLowerCase()
      )
    )
    .filter(Boolean);

  if (!orderedExecutives.length) {

    console.error(
      "ZAMINWALE.COM ROUND ROBIN: NO VALID EXECUTIVES FOUND ❌"
    );

    continue;
  }

  // FIND LAST ASSIGNED LEAD FROM ZAMINWALE.COM PAGE

  const lastLead = await Lead.findOne({

    source: "Facebook",

    meta_page_id: shailaPageId,

    assigned_to_email: {
      $in: executiveEmails
    }

  }).sort({

    assignedDate: -1,
    created_date: -1

  });

  let nextIndex = 0;

  if (lastLead?.assigned_to_email) {

    const lastEmail = String(
      lastLead.assigned_to_email
    ).toLowerCase();

    const lastIndex = executiveEmails.findIndex(
      (email) =>
        email.toLowerCase() === lastEmail
    );

    if (lastIndex !== -1) {

      nextIndex =
        (lastIndex + 1) % orderedExecutives.length;

    }
  }

  const nextExecutive =
    orderedExecutives[nextIndex];

  assignment = {

    assigned_to_email: nextExecutive.email,

    assigned_to:
      nextExecutive.name ||
      nextExecutive.userName ||
      nextExecutive.username ||
      nextExecutive.email

  };

  console.log(
    "=========================================="
  );

  console.log(
    "ZAMINWALE.COM ROUND ROBIN ASSIGNED:",
    assignment.assigned_to_email
  );

  console.log(
    "LAST EXECUTIVE:",
    lastLead?.assigned_to_email || "NONE"
  );

  console.log(
    "NEXT EXECUTIVE:",
    assignment.assigned_to_email
  );

  console.log(
    "=========================================="
  );

}

// ==========================================
// ALL OTHER FACEBOOK PAGES
// ROUND ROBIN - ONLY 4 EXECUTIVES
// ==========================================

else {

  const executiveEmails = [
    "jyoti@zaminwale.com",
    "rakhi@zaminwale.com",
    "manisha@zaminwale.com",
    "vrushali@zaminwale.com"
  ];

  const executives = await User.find({

    email: {
      $in: executiveEmails
    }

  }).select("name userName username email");

  if (!executives.length) {

    console.error(
      "META ROUND ROBIN: NO EXECUTIVES FOUND ❌"
    );

    continue;
  }

  // FIXED ORDER
  // Jyoti → Rakhi → Manisha → Vrushali

  const orderedExecutives = executiveEmails
    .map((email) =>
      executives.find(
        (user) =>
          String(user.email || "").toLowerCase() ===
          email.toLowerCase()
      )
    )
    .filter(Boolean);

  if (!orderedExecutives.length) {

    console.error(
      "META ROUND ROBIN: NO VALID EXECUTIVES FOUND ❌"
    );

    continue;
  }

  // FIND LAST ASSIGNED LEAD

  const lastLead = await Lead.findOne({

    source: "Facebook",

    assigned_to_email: {
      $in: executiveEmails
    },

    meta_page_id: {
      $nin: [
        "1344614122070935",
        "104674325032897"
      ]
    }

  }).sort({

    assignedDate: -1,
    created_date: -1

  });

  let nextIndex = 0;

  if (lastLead?.assigned_to_email) {

    const lastEmail = String(
      lastLead.assigned_to_email
    ).toLowerCase();

    const lastIndex = executiveEmails.findIndex(
      (email) =>
        email.toLowerCase() === lastEmail
    );

    if (lastIndex !== -1) {

      nextIndex =
        (lastIndex + 1) % executiveEmails.length;

    }
  }

  const nextExecutive =
    orderedExecutives[nextIndex];

  assignment = {

    assigned_to_email: nextExecutive.email,

    assigned_to:
      nextExecutive.name ||
      nextExecutive.userName ||
      nextExecutive.username ||
      nextExecutive.email

  };

  console.log(
    "=========================================="
  );

  console.log(
    "META ROUND ROBIN ASSIGNED:",
    assignment.assigned_to_email
  );

  console.log(
    "LAST META EXECUTIVE:",
    lastLead?.assigned_to_email || "NONE"
  );

  console.log(
    "NEXT META EXECUTIVE:",
    assignment.assigned_to_email
  );

  console.log(
    "=========================================="
  );

}

// ======================================
        // CREATE LEAD
        // ======================================

        const lead =
          await Lead.create({
            name: name || "Meta Lead",

            phone,

            email: email || "",

            city: city || "",

           project:
           String(pageId || "").trim() === "1344614122070935"
           ? "Affordable Life"
           : (project || ""),
            source: "Facebook",

            subSource: "Meta",

            status: "New",

            assigned_to:
              assignment.assigned_to_email,

            assigned_to_email:
              assignment.assigned_to_email,

            assignedTo:
              assignment.assigned_to,

            assignedDate: new Date(),

            created_by: "Meta Lead Ads",

            created_date: new Date(),

            meta_lead_id:
              String(leadgenId),

            meta_page_id:
              String(pageId || ""),



             meta_page_name:
  metaPageName,

// ==========================================
// META AD / CAMPAIGN DETAILS
// ==========================================

ad_id:
  campaignDetails.ad_id,

ad_name:
  campaignDetails.ad_name,

meta_adset_id:
  campaignDetails.adset_id,

meta_adset_name:
  campaignDetails.adset_name,


meta_campaign_id:
  campaignDetails.campaign_id,

meta_campaign_name:
  campaignDetails.campaign_name,

meta_campaign_lookup_status:
  campaignDetails.lookup_status,

meta_form_id:
  String(formId || ""),

meta_ad_id:
  String(adId || ""),


            meta_created_time:
              metaLead.created_time
                ? new Date(
                    metaLead.created_time
                  )
                : null,

            meta_field_data:
              fieldData
          });


        console.log(
          "=========================================="
        );

        console.log(
          "META LEAD CREATED ✅"
        );

        console.log(
          "Mongo ID:",
          lead._id
        );

        console.log(
          "Name:",
          lead.name
        );

        console.log(
          "Phone:",
          lead.phone
        );

        console.log(
          "Assigned:",
          assignment.assigned_to_email
        );

        console.log(
          "=========================================="
        );


        // ======================================
        // SOCKET NOTIFICATION
        // ======================================

        if (
          assignment.assigned_to_email &&
          typeof io !== "undefined"
        ) {
          io.to(
            `executive_${assignment.assigned_to_email}`
          ).emit(
            "new-lead",
            {
              leadId: lead._id,

              name: lead.name,

              phone: lead.phone,

              project: lead.project,

              source: "Meta Lead Ads",

              assigned_to:
                assignment.assigned_to_email
            }
          );
        }
      }
    }
  } catch (error) {
    console.error(
      "=========================================="
    );

    console.error(
      "META WEBHOOK PROCESSING ERROR ❌"
    );  

    console.error(
      error?.response?.data ||
      error.message ||
      error
    );
   
    console.error(
      "=========================================="
    );
  }
});


/* =========================================
   SAVE DAILY REPORT
========================================= */

app.post("/api/daily-report", async (req, res) => {

  try {

    const {

      executive_email,
      executive_name,
      totalCalls,
      connectedCalls,
      interested,
      followups,
      siteVisits,
      bookings,
      pendingWork,
      tomorrowPlan,
      summary

    } = req.body;

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const existing = await DailyReport.findOne({

      executive_email,

      reportDate: {
        $gte: today,
        $lt: tomorrow
      }

    });

    if (existing) {

      existing.totalCalls = totalCalls;
      existing.connectedCalls = connectedCalls;
      existing.interested = interested;
      existing.followups = followups;
      existing.siteVisits = siteVisits;
      existing.bookings = bookings;
      existing.pendingWork = pendingWork;
      existing.tomorrowPlan = tomorrowPlan;
      existing.summary = summary;

      await existing.save();

      return res.json({
        message: "Today's report updated ✅",
        report: existing
      });

    }

  
    const report = await DailyReport.create({

      executive_email,
      executive_name,
      totalCalls,
      connectedCalls,
      interested,
      followups,
      siteVisits,
      bookings,
      pendingWork,
      tomorrowPlan,
      summary

    });

    res.json({

      message: "Daily Report Saved ✅",

      report

    });

  }

  catch (err) {

    console.log(err);

    res.status(500).json({

      message: "Unable to save report ❌"

    });

  }

});

/* =========================================================
   MONTHLY REPORT
   Executive-wise monthly performance
========================================================= */

app.get("/api/monthly-report", async (req, res) => {
  try {
    const { month } = req.query;

    /*
      month format:
      2026-08
    */

    if (!month) {
      return res.status(400).json({
        message: "Month is required",
      });
    }

    const [year, monthNumber] = month.split("-").map(Number);

    if (!year || !monthNumber) {
      return res.status(400).json({
        message: "Invalid month format. Use YYYY-MM",
      });
    }

    /*
      Start of selected month
    */
    const startDate = new Date(
      year,
      monthNumber - 1,
      1,
      0,
      0,
      0,
      0
    );

    /*
      Start of next month
    */
    const endDate = new Date(
      year,
      monthNumber,
      1,
      0,
      0,
      0,
      0
    );

    console.log(
      "MONTHLY REPORT:",
      startDate,
      "TO",
      endDate
    );

    /* =====================================================
       STEP 1
       Find leads assigned in selected month
    ===================================================== */

    const report = await Lead.aggregate([

      {
        $match: {
          assigned_to: {
            $exists: true,
            $nin: [
              null,
              "",
              "null",
              "undefined"
            ],
          },

          /*
            Proper assignment date.

            For old leads where assignedAt doesn't exist,
            createdAt is used as fallback.
          */

          $expr: {
            $and: [
              {
                $gte: [
                  {
                    $ifNull: [
                      "$assignedAt",
                      "$createdAt"
                    ],
                  },
                  startDate,
                ],
              },

              {
                $lt: [
                  {
                    $ifNull: [
                      "$assignedAt",
                      "$createdAt"
                    ],
                  },
                  endDate,
                ],
              },
            ],
          },
        },
      },

      /* =====================================================
         GROUP BY EXECUTIVE
      ===================================================== */

      {
        $group: {
          _id: {
            $toLower: {
              $trim: {
                input: "$assigned_to",
              },
            },
          },

          assigned: {
            $sum: 1,
          },

          /* Ringing */

          ringing: {
            $sum: {
              $cond: [
                {
                  $in: [
                    {
                      $toLower: {
                        $ifNull: [
                          "$status",
                          ""
                        ],
                      },
                    },

                    [
                      "ringing",
                      "call ringing",
                    ],
                  ],
                },

                1,
                0,
              ],
            },
          },

          /* Interested + Very Interested */

          interested: {
            $sum: {
              $cond: [
                {
                  $in: [
                    "$status",

                    [
                      "Interested",
                      "Very Interested",
                    ],
                  ],
                },

                1,
                0,
              ],
            },
          },

          /* Site Visit */

          siteVisit: {
            $sum: {
              $cond: [
                {
                  $or: [
                    {
                      $eq: [
                        "$visit_created",
                        true,
                      ],
                    },

                    {
                      $eq: [
                        "$visit_status",
                        "Done",
                      ],
                    },

                    {
                      $eq: [
                        "$visit_status",
                        "Site Visit Done",
                      ],
                    },
                  ],
                },

                1,
                0,
              ],
            },
          },

          /* Booking */

          booking: {
            $sum: {
              $cond: [
                {
                  $eq: [
                    "$status",
                    "Booked",
                  ],
                },

                1,
                0,
              ],
            },
          },
        },
      },

      /* =====================================================
         SORT
      ===================================================== */

      {
        $sort: {
          assigned: -1,
        },
      },

      /* =====================================================
         OUTPUT
      ===================================================== */

      {
        $project: {
          _id: 0,

          executive: "$_id",

          assigned: 1,
          ringing: 1,
          interested: 1,
          siteVisit: 1,
          booking: 1,
        },
      },
    ]);

    /* =====================================================
       TOTAL
    ===================================================== */

    const totals = report.reduce(
      (acc, item) => {
        acc.assigned += item.assigned || 0;
        acc.ringing += item.ringing || 0;
        acc.interested += item.interested || 0;
        acc.siteVisit += item.siteVisit || 0;
        acc.booking += item.booking || 0;

        return acc;
      },

      {
        assigned: 0,
        ringing: 0,
        interested: 0,
        siteVisit: 0,
        booking: 0,
      }
    );

    res.json({
      success: true,

      month,

      from: startDate,
      to: endDate,

      totals,

      data: report,
    });

  } catch (err) {

    console.error(
      "MONTHLY REPORT ERROR:",
      err
    );

    res.status(500).json({
      success: false,
      message: "Monthly Report Failed",
    });
  }
});


/* =========================================
   MY DAILY REPORTS
========================================= */

app.get("/api/my-daily-reports", async (req, res) => {

  try {

    const { email } = req.query;

    if (!email) {

      return res.status(400).json({
        message: "Email required"
      });

    }

    const reports = await DailyReport.find({

      executive_email: email
        .toLowerCase()
        .trim()

    })

      .sort({

        reportDate: -1

      });

    res.json(reports);

  }

  catch (err) {

    console.log(err);

    res.status(500).json({

      message: "Error fetching reports"

    });

  }

});

/* =========================================================
   PENDING LEADS REPORT
========================================================= */

app.get("/api/pending-leads-report", async (req, res) => {
  try {
    const { email } = req.query;

    /* =====================================================
       1. BASIC VALIDATION
    ===================================================== */

    if (!email) {
      return res.status(400).json({
        success: false,
        message: "Email is required",
      });
    }

    const normalizedEmail = String(email)
      .trim()
      .toLowerCase();

    /* =====================================================
       2. GET LOGGED-IN USER
    ===================================================== */

    const user = await User.findOne({
      email: normalizedEmail,
    }).lean();

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    /* =====================================================
       3. ROLE
    ===================================================== */

    const role = String(user.role || "")
      .trim()
      .toLowerCase();

    let match = {};

    /* =====================================================
       ADMIN
       Admin = ALL pending leads
    ===================================================== */

    if (role === "admin") {
      // No assignment filter
    }

    /* =====================================================
       EXECUTIVE
    ===================================================== */

    else if (role === "executive") {
      match = {
        $or: [
          {
            assigned_to: normalizedEmail,
          },
          {
            assigned_to_email: normalizedEmail,
          },
          {
            assignedToEmail: normalizedEmail,
          },
        ],
      };
    }

    /* =====================================================
       MANAGER
    ===================================================== */

    else if (role === "manager") {
      match = {
        $or: [
          {
            assigned_manager: normalizedEmail,
          },
          {
            assigned_manager_email: normalizedEmail,
          },
          {
            assignedManagerEmail: normalizedEmail,
          },
        ],
      };
    }

    /* =====================================================
       OTHER ROLE
    ===================================================== */

    else {
      return res.status(403).json({
        success: false,
        message: "Unauthorized access",
      });
    }

    /* =====================================================
       4. PENDING STATUS
    ===================================================== */

    const pendingStatuses = [
      "New",
    ];

    match.status = {
      $in: pendingStatuses,
    };

    /* =====================================================
       5. FETCH LEADS
    ===================================================== */

    const leads = await Lead.find(match)
      .sort({
        assignedDate: 1,
        createdAt: 1,
      })
      .lean();

    /* =====================================================
       6. RESPONSE
    ===================================================== */

    return res.status(200).json({
      success: true,
      count: leads.length,
      leads,
    });

  } catch (error) {
    console.error(
      "Pending Lead Report Error:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Failed to load pending lead report",
      error:
        process.env.NODE_ENV === "development"
          ? error.message
          : undefined,
    });
  }
});

/* =========================================
   ALL DAILY REPORTS
========================================= */

app.get("/api/all-daily-reports", async (req, res) => {

  try {

    const reports = await DailyReport.find()

      .sort({

        reportDate: -1

      });

    res.json(reports);

  }

  catch (err) {

    console.log(err);

    res.status(500).json({

      message: "Error fetching reports"

    });

  }

});

app.post(
"/api/daily-report",

async(req,res)=>{

try{

const report =
new DailyReport(req.body);

await report.save();

res.json({

success:true

});

}

catch(err){

console.log(err);

res.status(500).json({

success:false

});

}

});

app.get(
"/api/daily-report/:email",

async(req,res)=>{


  
try{

const reports =
await DailyReport.find({

executive_email:
req.params.email

})
.sort({

createdAt:-1

});

res.json(reports);

}

catch(err){

console.log(err);

res.status(500).json([]);

}

});
// ==========================================
// BULK UPDATE CAMPAIGN NAME BY PHONE NUMBERS
// ==========================================

app.post("/api/update-campaign-by-phone-list", async (req, res) => {
  try {
    const updates = req.body.updates || [];

    if (!Array.isArray(updates) || updates.length === 0) {
      return res.status(400).json({
        success: false,
        message: "updates array is required"
      });
    }

    let updatedCount = 0;
    let matchedCount = 0;
    let notFound = [];

    for (const item of updates) {
      const rawPhone = String(item.phone || "");
      const phone = rawPhone.replace(/\D/g, "").slice(-10);

      const campaignName = String(item.campaignName || "").trim();

      if (!phone || !campaignName) {
        continue;
      }

      const lead = await Lead.findOne({
        phone: phone
      });

      if (!lead) {
        notFound.push({
          phone,
          campaignName
        });
        continue;
      }

      matchedCount++;

      lead.meta_campaign_name = campaignName;

      await lead.save();

      updatedCount++;
    }

    return res.json({
      success: true,
      requested: updates.length,
      matched: matchedCount,
      updated: updatedCount,
      notFound
    });

  } catch (error) {
    console.error("BULK CAMPAIGN UPDATE ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update campaign names",
      error: error.message
    });
  }
});


/* =========================================
   WHATSAPP CLOUD API WEBHOOK
   ZAMINWALE CRM
========================================= */

// =========================================
// 1. WHATSAPP WEBHOOK VERIFICATION
// =========================================

app.get("/api/whatsapp/webhook", (req, res) => {
  try {
    const mode = req.query["hub.mode"];
    const token = req.query["hub.verify_token"];
    const challenge = req.query["hub.challenge"];

    const VERIFY_TOKEN =
      process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN;

    if (
      mode === "subscribe" &&
      VERIFY_TOKEN &&
      token === VERIFY_TOKEN
    ) {
      console.log("WHATSAPP WEBHOOK VERIFIED");

      return res.status(200).send(challenge);
    }

    console.log("WHATSAPP WEBHOOK VERIFICATION FAILED");

    return res.sendStatus(403);

  } catch (error) {
    console.error("WHATSAPP VERIFY ERROR:", error);
    return res.sendStatus(500);
  }
});


// =========================================
// 2. WHATSAPP INCOMING MESSAGES & STATUS
// =========================================

app.post("/api/whatsapp/webhook", (req, res) => {
  try {
    const body = req.body;

    if (body && body.object === "whatsapp_business_account") {

      const entries = body.entry || [];

      entries.forEach((entry) => {

        const changes = entry.changes || [];

        changes.forEach((change) => {

          const value = change.value || {};

          // =================================
          // INCOMING WHATSAPP MESSAGES
          // =================================

          if (change.field === "messages") {

            const messages = value.messages || [];

            messages.forEach((message) => {

              console.log("WHATSAPP INCOMING MESSAGE:", {
                from: message.from,
                message_id: message.id,
                type: message.type,
                timestamp: message.timestamp
              });

            });

            // =================================
            // MESSAGE DELIVERY / READ STATUS
            // =================================

            const statuses = value.statuses || [];

            statuses.forEach((status) => {

              console.log("WHATSAPP MESSAGE STATUS:", {
                message_id: status.id,
                recipient_id: status.recipient_id,
                status: status.status,
                timestamp: status.timestamp
              });

            });

          }

        });

      });

      return res.sendStatus(200);
    }

    return res.sendStatus(200);

  } catch (error) {

    console.error("WHATSAPP WEBHOOK ERROR:", error);

    return res.sendStatus(500);
  }
});


server.listen(PORT, () => {

  console.log(
    `🚀 Server running on port ${PORT}`
  );

});

