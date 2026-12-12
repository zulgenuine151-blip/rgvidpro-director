@echo off
title SWD Pro Edit - Mencari template ikut genre
cd /d "%~dp0"
echo Tutup MULA.bat dahulu jika ia sedang berjalan. Jangan guna tetikus/papan kekunci sehingga selesai.
echo Henti segera: gerakkan tetikus ke penjuru KIRI ATAS skrin.
timeout /t 5
python pilih.py cari
echo.
echo Selesai. Beritahu Claude.
pause
