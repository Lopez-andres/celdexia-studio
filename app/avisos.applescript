on run
	try
		set aqui to POSIX path of (path to me)
		set t to paragraphs of (read POSIX file (aqui & "/../.aviso.txt") as «class utf8»)
		display notification (item 2 of t) with title (item 1 of t) sound name "Celdexia"
	end try
	delay 2
end run
