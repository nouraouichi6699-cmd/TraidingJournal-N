//+------------------------------------------------------------------+
//| MizanCalendarExport.mq5                                          |
//| One-time export of MT5's built-in economic calendar to a CSV     |
//| file, for Mizan's admin import (the lean's 5-year history).      |
//|                                                                  |
//| Columns: time (UTC), currency, country (EU, DE, JP...), title,  |
//| impact, actual, forecast, previous.                              |
//|                                                                  |
//| Read-only script: it never trades and never sends anything over  |
//| the network. Run it once on any chart; the file lands in         |
//| <Data folder>\MQL5\Files\ (File > Open Data Folder).             |
//+------------------------------------------------------------------+
#property copyright "Mizan"
#property version   "1.10"
#property script_show_inputs

input int    InpYears  = 5;                          // Years of history to export
input bool   InpMedium = true;                       // Include medium-impact releases (high is always included)
input string InpFile   = "mizan_calendar_5y.csv";    // File name (in MQL5\Files)

string CUR[9] = {"USD", "EUR", "GBP", "JPY", "AUD", "CAD", "CHF", "NZD", "CNY"};

// Same value format as MizanSync.mq5 (scaled by 10^6, LONG_MIN = no value), so the keys and numbers line up.
string CalValue(const long raw, const uint digits, const ENUM_CALENDAR_EVENT_UNIT unit, const ENUM_CALENDAR_EVENT_MULTIPLIER mult)
  {
   if(raw == LONG_MIN)
      return "";
   string s = DoubleToString(raw / 1000000.0, (int)digits);
   switch(mult)
     {
      case CALENDAR_MULTIPLIER_THOUSANDS: s += "K"; break;
      case CALENDAR_MULTIPLIER_MILLIONS:  s += "M"; break;
      case CALENDAR_MULTIPLIER_BILLIONS:  s += "B"; break;
      case CALENDAR_MULTIPLIER_TRILLIONS: s += "T"; break;
     }
   if(unit == CALENDAR_UNIT_PERCENT)
      s += "%";
   return s;
  }

// CSV field: quoted, inner quotes doubled.
string Q(string s)
  {
   StringReplace(s, "\"", "\"\"");
   return "\"" + s + "\"";
  }

// ISO time in UTC (server time minus the current server offset, as MizanSync does).
string IsoUtc(const datetime tServer, const long offset)
  {
   string s = TimeToString(tServer - (datetime)offset, TIME_DATE | TIME_MINUTES);
   StringReplace(s, ".", "-");
   StringReplace(s, " ", "T");
   return s + ":00Z";
  }

void OnStart()
  {
   int fh = FileOpen(InpFile, FILE_WRITE | FILE_TXT | FILE_ANSI, 0, CP_UTF8);
   if(fh == INVALID_HANDLE)
     {
      Alert("Mizan export: cannot create ", InpFile, " (error ", GetLastError(), ")");
      return;
     }
   FileWriteString(fh, "time,currency,country,title,impact,actual,forecast,previous\n");

   long offset = (long)TimeTradeServer() - (long)TimeGMT();
   datetime now = TimeTradeServer();
   int rows = 0;

   // year by year, so one request never gets too big
   for(int y = InpYears; y >= 1; y--)
     {
      datetime from = now - (datetime)(y * 365 * 86400);
      datetime to   = now - (datetime)((y - 1) * 365 * 86400);
      for(int c = 0; c < ArraySize(CUR); c++)
        {
         MqlCalendarValue values[];
         if(!CalendarValueHistory(values, from, to, NULL, CUR[c]))
            continue;
         for(int i = 0; i < ArraySize(values); i++)
           {
            if(values[i].actual_value == LONG_MIN)
               continue; // not released (or no figure): nothing to learn from
            MqlCalendarEvent ev;
            if(!CalendarEventById(values[i].event_id, ev))
               continue;
            string imp;
            if(ev.importance == CALENDAR_IMPORTANCE_HIGH)
               imp = "high";
            else if(InpMedium && ev.importance == CALENDAR_IMPORTANCE_MODERATE)
               imp = "medium";
            else
               continue;
            // the country that publishes it (EU, DE, FR, JP...): several euro countries share EUR and the same title
            MqlCalendarCountry country;
            string cc = CalendarCountryById(ev.country_id, country) ? country.code : "";
            FileWriteString(fh, IsoUtc(values[i].time, offset) + "," + CUR[c] + "," + cc + "," + Q(ev.name) + "," + imp + ","
                            + Q(CalValue(values[i].actual_value, ev.digits, ev.unit, ev.multiplier)) + ","
                            + Q(CalValue(values[i].forecast_value, ev.digits, ev.unit, ev.multiplier)) + ","
                            + Q(CalValue(values[i].prev_value, ev.digits, ev.unit, ev.multiplier)) + "\n");
            rows++;
           }
        }
      Comment("Mizan export: ", InpYears - y + 1, "/", InpYears, " years, ", rows, " releases...");
     }
   FileClose(fh);
   Comment("");
   Alert("Mizan export: ", rows, " releases saved to MQL5\\Files\\", InpFile);
  }
//+------------------------------------------------------------------+
